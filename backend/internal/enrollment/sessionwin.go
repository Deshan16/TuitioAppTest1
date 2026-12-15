package enrollment

import (
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/auth"
	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

var (
	errNoStudent   = errors.New("no student has this card number")
	errNotEnrolled = errors.New("this student is not enrolled in this class")
	errNoSession     = errors.New("there is no class on this date")
	errCancelled   = errors.New("this class is cancelled. Ask the student to go home")
	errFinished    = errors.New("this class has already finished")
)

type sessionCheckInResult struct {
	StudentID int64  `json:"student_id"`
	Name      string `json:"name"`
	Grade     string `json:"grade"`
	Status    string `json:"status"` // present or late
	Already   bool   `json:"already"`
	ThisMonth int64  `json:"this_month_cents"`
	LastMonth int64  `json:"last_month_cents"`
	Admission int64  `json:"admission_cents"`
}

// sessionCheckIn marks one student present for one specific class today.
func (h *Handler) sessionCheckIn(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Card int64 `json:"card"`
	}
	if !httpapi.Decode(w, r, &in) {
		return
	}
	course, err := strconv.Atoi(r.PathValue("id"))
	date := r.PathValue("date")
	now := time.Now().In(colombo)
	if _, derr := time.Parse(time.DateOnly, date); err != nil || derr != nil || date != now.Format(time.DateOnly) {
		httpapi.Error(w, http.StatusBadRequest, "check-in works for today's classes only")
		return
	}
	ctx := r.Context()
	user, _ := auth.UserFrom(ctx)
	res := sessionCheckInResult{StudentID: in.Card}

	err = pgx.BeginFunc(ctx, h.db, func(tx pgx.Tx) error {
		err := tx.QueryRow(ctx, `
			SELECT st.student_name, g.grade_name FROM student st
			JOIN grade g USING (grade_id) WHERE st.student_id = $1`, in.Card).Scan(&res.Name, &res.Grade)
		if errors.Is(err, pgx.ErrNoRows) {
			return errNoStudent
		}
		if err != nil {
			return err
		}
		var enrolled bool
		if err := tx.QueryRow(ctx, `
			SELECT EXISTS (SELECT 1 FROM enrollment
			WHERE student_id = $1 AND course_id = $2 AND left_on IS NULL
			  AND enrolled_on <= $3::text::date)`, in.Card, course, date).Scan(&enrolled); err != nil {
			return err
		}
		if !enrolled {
			return errNotEnrolled
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO session (course_id, class_room_id, session_date, start_time, end_time)
			SELECT course_id, class_room_id, $2::text::date, start_time,
			       start_time + make_interval(mins => duration)
			FROM course
			WHERE course_id = $1 AND is_active AND weekday = extract(isodow FROM $2::text::date)
			ON CONFLICT (course_id, session_date) DO NOTHING`, course, date); err != nil {
			return err
		}
		var sessionID int64
		var status string
		var started *time.Time
		err = tx.QueryRow(ctx, `
			SELECT session_id, status, actual_start_time FROM session
			WHERE course_id = $1 AND session_date = $2::text::date`,
			course, date).Scan(&sessionID, &status, &started)
		if errors.Is(err, pgx.ErrNoRows) {
			return errNoSession
		}
		if err != nil {
			return err
		}
		switch status {
		case "cancelled":
			return errCancelled
		case "completed":
			return errFinished
		}
		mark := "present"
		if started != nil && now.After(*started) {
			mark = "late"
		}
		err = tx.QueryRow(ctx, `
			INSERT INTO attendance (student_id, session_id, marked_by, status)
			VALUES ($1, $2, $3, $4)
			ON CONFLICT (student_id, session_id) DO UPDATE
			SET status = excluded.status, marked_by = excluded.marked_by, marked_at = now()
			WHERE attendance.status = 'absent'
			RETURNING status`, in.Card, sessionID, user.ID, mark).Scan(&res.Status)
		if errors.Is(err, pgx.ErrNoRows) { // already marked earlier
			res.Already = true
			return tx.QueryRow(ctx, `SELECT status FROM attendance
				WHERE student_id = $1 AND session_id = $2`, in.Card, sessionID).Scan(&res.Status)
		}
		return err
	})
	switch {
	case errors.Is(err, errNoStudent):
		httpapi.Error(w, http.StatusNotFound, err.Error())
		return
	case errors.Is(err, errNotEnrolled), errors.Is(err, errNoSession),
		errors.Is(err, errCancelled), errors.Is(err, errFinished):
		httpapi.Error(w, http.StatusConflict, err.Error())
		return
	case err != nil:
		httpapi.DBError(w, err)
		return
	}

	first := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, colombo)
	for back := 0; back <= 1; back++ {
		month := first.AddDate(0, -back, 0).Format(time.DateOnly)
		s, err := loadSummary(ctx, h.db, ref{in.Card, course}, month)
		if errors.Is(err, errFeesNotSet) {
			continue
		}
		if err != nil {
			httpapi.DBError(w, err)
			return
		}
		if back == 0 {
			res.ThisMonth, res.Admission = s.MonthlyBalance, s.AdmissionBalance
		} else {
			res.LastMonth = s.MonthlyBalance
		}
	}
	httpapi.JSON(w, http.StatusOK, res)
}

type classStudent struct {
	ID      int64    `json:"id"`
	Name    string   `json:"name"`
	GradeID int      `json:"grade_id"`
	Mobiles []string `json:"mobiles"`
}

// classStudents lists the students currently enrolled in a class.
func (h *Handler) classStudents(w http.ResponseWriter, r *http.Request) {
	course, err := strconv.Atoi(r.PathValue("id"))
	if err != nil {
		httpapi.Error(w, http.StatusBadRequest, "invalid class id")
		return
	}
	rows, err := h.db.Query(r.Context(), `
		SELECT st.student_id, st.student_name, st.grade_id,
		       array_remove(array_agg(m.mobile_number), NULL)
		FROM enrollment e
		JOIN student st USING (student_id)
		LEFT JOIN student_mobile_number m USING (student_id)
		WHERE e.course_id = $1 AND e.left_on IS NULL
		GROUP BY st.student_id ORDER BY st.student_name`, course)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[classStudent])
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, list)
}
