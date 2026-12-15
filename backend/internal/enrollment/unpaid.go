package enrollment

import (
	"net/http"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

type due struct {
	StudentID int64  `json:"student_id"`
	Name      string `json:"name"`
	Subject   string `json:"subject"`
	Balance   int64  `json:"balance_cents"`
}

// unpaid lists monthly fees still owed. The fee rule stays in monthlyDue.
func (h *Handler) unpaid(w http.ResponseWriter, r *http.Request) {
	month, ok := firstDay(r.URL.Query().Get("month"))
	if !ok {
		httpapi.Error(w, http.StatusBadRequest, "month must be YYYY-MM")
		return
	}
	rows, err := h.db.Query(r.Context(), `
		SELECT st.student_id, st.student_name, su.subject_name, f.monthly_fee_cents, count(*),
		  (SELECT coalesce(sum(amount_cents), 0)::bigint FROM payment p
		    WHERE p.student_id = st.student_id AND p.course_id = c.course_id
		      AND p.fee_month = $1::text::date AND p.voided_at IS NULL)
		FROM attendance a
		JOIN session s USING (session_id)
		JOIN course c USING (course_id)
		JOIN subject su USING (subject_id)
		JOIN student st ON st.student_id = a.student_id
		JOIN LATERAL (SELECT monthly_fee_cents FROM course_fee
		  WHERE course_id = c.course_id AND from_month <= $1::text::date
		  ORDER BY from_month DESC LIMIT 1) f ON true
		WHERE a.status <> 'absent' AND s.status <> 'cancelled' AND s.session_date >= $1::text::date
		  AND s.session_date < $1::text::date + interval '1 month'
		GROUP BY st.student_id, c.course_id, su.subject_name, f.monthly_fee_cents
		ORDER BY st.student_name`, month)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	list := []due{}
	var d due
	var fee, paid int64
	var attended int
	_, err = pgx.ForEachRow(rows, []any{&d.StudentID, &d.Name, &d.Subject, &fee, &attended, &paid},
		func() error {
			if d.Balance = monthlyDue(fee, attended) - paid; d.Balance > 0 {
				list = append(list, d)
			}
			return nil
		})
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, list)
}
