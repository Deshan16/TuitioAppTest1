package enrollment

import (
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/auth"
	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

var errNoClass = errors.New("student is not enrolled, or there is no class on that date")

// markAttendance marks a student present, creating the day's session if needed.
func (h *Handler) markAttendance(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ref
		Date string `json:"date"` // YYYY-MM-DD
	}
	if !httpapi.Decode(w, r, &in) {
		return
	}
	if _, err := time.Parse(time.DateOnly, in.Date); err != nil {
		httpapi.Error(w, http.StatusBadRequest, "date must be YYYY-MM-DD")
		return
	}
	ctx := r.Context()
	user, _ := auth.UserFrom(ctx)
	err := pgx.BeginFunc(ctx, h.db, func(tx pgx.Tx) error {
		var ok bool
		if err := tx.QueryRow(ctx, `
			SELECT EXISTS (SELECT 1 FROM enrollment
			WHERE student_id = $1 AND course_id = $2
			  AND enrolled_on <= $3::text::date
			  AND (left_on IS NULL OR left_on >= $3::text::date)
			  AND $3::text::date <= (now() AT TIME ZONE 'Asia/Colombo')::date)`,
			in.StudentID, in.CourseID, in.Date).Scan(&ok); err != nil {
			return err
		}
		if !ok {
			return errNoClass
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO session (course_id, class_room_id, session_date, start_time, end_time)
			SELECT course_id, class_room_id, $2::text::date, start_time,
			       start_time + make_interval(mins => duration)
			FROM course
			WHERE course_id = $1 AND is_active AND weekday = extract(isodow FROM $2::text::date)
			ON CONFLICT (course_id, session_date) DO NOTHING`,
			in.CourseID, in.Date); err != nil {
			return err
		}
		tag, err := tx.Exec(ctx, `
			INSERT INTO attendance (student_id, session_id, marked_by, status)
			SELECT $1, session_id, $4, 'present' FROM session
			WHERE course_id = $2 AND session_date = $3::text::date AND status <> 'cancelled'
			ON CONFLICT (student_id, session_id) DO UPDATE
			SET status = 'present', marked_by = excluded.marked_by, marked_at = now()`,
			in.StudentID, in.CourseID, in.Date, user.ID)
		if err == nil && tag.RowsAffected() == 0 {
			return errNoClass
		}
		return err
	})
	switch {
	case errors.Is(err, errNoClass):
		httpapi.Error(w, http.StatusBadRequest, err.Error())
	case err != nil:
		httpapi.DBError(w, err)
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}
