package enrollment

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/auth"
	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

var errFeesNotSet = errors.New("fees are not set for this course and month")

// monthlyDue is the fee rule: none attended is free, 1-2 classes is half, 3+ is full.
func monthlyDue(fee int64, attended int) int64 {
	switch {
	case attended <= 0:
		return 0
	case attended <= 2:
		return fee / 2
	default:
		return fee
	}
}

type summary struct {
	Attended         int   `json:"attended"`
	MonthlyFee       int64 `json:"monthly_fee_cents"`
	MonthlyPaid      int64 `json:"monthly_paid_cents"`
	MonthlyDue       int64 `json:"monthly_due_cents"`
	MonthlyBalance   int64 `json:"monthly_balance_cents"`
	AdmissionBalance int64 `json:"admission_balance_cents"`
}

type querier interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

func loadSummary(ctx context.Context, q querier, id ref, month string) (summary, error) {
	var s summary
	var fee *int64
	var admission, paid, admissionPaid int64
	err := q.QueryRow(ctx, `
		SELECT
		 (SELECT monthly_fee_cents FROM course_fee
		   WHERE course_id = $2 AND from_month <= $3::text::date
		   ORDER BY from_month DESC LIMIT 1),
		 coalesce((SELECT admission_fee_cents FROM course_fee
		   WHERE course_id = $2 AND from_month <= e.enrolled_on
		   ORDER BY from_month DESC LIMIT 1), 0),
		 (SELECT count(*) FROM attendance a JOIN session s USING (session_id)
		   WHERE a.student_id = $1 AND s.course_id = $2 AND a.status <> 'absent' AND s.status <> 'cancelled'
		     AND s.session_date >= $3::text::date
		     AND s.session_date < $3::text::date + interval '1 month'),
		 (SELECT coalesce(sum(amount_cents), 0)::bigint FROM payment
		   WHERE student_id = $1 AND course_id = $2 AND fee_month = $3::text::date AND voided_at IS NULL),
		 (SELECT coalesce(sum(amount_cents), 0)::bigint FROM payment
		   WHERE student_id = $1 AND course_id = $2 AND kind = 'admission' AND voided_at IS NULL)
		FROM enrollment e WHERE e.student_id = $1 AND e.course_id = $2`,
		id.StudentID, id.CourseID, month).Scan(&fee, &admission, &s.Attended, &paid, &admissionPaid)
	if err != nil {
		return s, err
	}
	if fee == nil {
		return s, errFeesNotSet
	}
	s.MonthlyFee, s.MonthlyPaid = *fee, paid
	s.MonthlyDue = monthlyDue(*fee, s.Attended)
	s.MonthlyBalance = s.MonthlyDue - paid
	s.AdmissionBalance = admission - admissionPaid
	return s, nil
}

func firstDay(month string) (string, bool) {
	t, err := time.Parse("2006-01", month)
	return t.Format(time.DateOnly), err == nil
}

func (h *Handler) getFees(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	student, err1 := strconv.ParseInt(q.Get("student_id"), 10, 64)
	course, err2 := strconv.Atoi(q.Get("course_id"))
	month, ok := firstDay(q.Get("month"))
	if err1 != nil || err2 != nil || !ok {
		httpapi.Error(w, http.StatusBadRequest, "student_id, course_id and month (YYYY-MM) are required")
		return
	}
	s, err := loadSummary(r.Context(), h.db, ref{student, course}, month)
	if err != nil {
		feeError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, s)
}

var errWrongAmount = errors.New("amount does not match the balance; reload the fees")

func (h *Handler) pay(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ref
		Kind   string `json:"kind"`
		Month  string `json:"month"`
		Amount int64  `json:"amount_cents"`
		// Advance pays the full monthly fee before attendance is known.
		Advance bool `json:"advance"`
	}
	if !httpapi.Decode(w, r, &in) {
		return
	}
	month, ok := firstDay(in.Month)
	if !ok || in.Amount <= 0 || (in.Kind != "monthly" && in.Kind != "admission") {
		httpapi.Error(w, http.StatusBadRequest, "check kind, month and amount_cents")
		return
	}
	ctx := r.Context()
	user, _ := auth.UserFrom(ctx)
	err := pgx.BeginFunc(ctx, h.db, func(tx pgx.Tx) error {
		// Lock the enrollment so a double click cannot charge twice.
		if _, err := tx.Exec(ctx,
			`SELECT 1 FROM enrollment WHERE student_id = $1 AND course_id = $2 FOR UPDATE`,
			in.StudentID, in.CourseID); err != nil {
			return err
		}
		s, err := loadSummary(ctx, tx, in.ref, month)
		if err != nil {
			return err
		}
		balance, feeMonth := s.MonthlyBalance, &month
		switch {
		case in.Kind == "admission":
			balance, feeMonth = s.AdmissionBalance, nil
		case in.Advance:
			// Only once, as the first payment of the month.
			if s.MonthlyPaid != 0 {
				return errWrongAmount
			}
			balance = s.MonthlyFee
		}
		if in.Amount != balance {
			return errWrongAmount
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO payment (student_id, course_id, kind, fee_month, amount_cents, received_by)
			VALUES ($1, $2, $3, $4::text::date, $5, $6)`,
			in.StudentID, in.CourseID, in.Kind, feeMonth, in.Amount, user.ID)
		return err
	})
	if err != nil {
		feeError(w, err)
		return
	}
	w.WriteHeader(http.StatusCreated)
}

func feeError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		httpapi.Error(w, http.StatusNotFound, "student is not enrolled in this course")
	case errors.Is(err, errFeesNotSet), errors.Is(err, errWrongAmount):
		httpapi.Error(w, http.StatusConflict, err.Error())
	default:
		httpapi.DBError(w, err)
	}
}
