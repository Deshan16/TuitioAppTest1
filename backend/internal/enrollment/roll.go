package enrollment

import (
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/auth"
	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

type rollEntry struct {
	ID      int64  `json:"id"`
	Name    string `json:"name"`
	Present bool   `json:"present"`
}

// getRoll lists the students of a class and who is marked present on a date.
func (h *Handler) getRoll(w http.ResponseWriter, r *http.Request) {
	course, err := strconv.Atoi(r.PathValue("id"))
	date := r.URL.Query().Get("date")
	if _, derr := time.Parse(time.DateOnly, date); err != nil || derr != nil {
		httpapi.Error(w, http.StatusBadRequest, "invalid class or date")
		return
	}
	rows, err := h.db.Query(r.Context(), `
		SELECT st.student_id, st.student_name, coalesce(a.status <> 'absent', false)
		FROM enrollment e
		JOIN student st USING (student_id)
		LEFT JOIN session s ON s.course_id = e.course_id AND s.session_date = $2::text::date
		LEFT JOIN attendance a ON a.session_id = s.session_id AND a.student_id = e.student_id
		WHERE e.course_id = $1 AND e.enrolled_on <= $2::text::date
		  AND (e.left_on IS NULL OR e.left_on >= $2::text::date)
		ORDER BY st.student_name`, course, date)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[rollEntry])
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, list)
}

// saveRoll marks the listed students present or absent in one transaction.
func (h *Handler) saveRoll(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Date     string  `json:"date"`
		Students []int64 `json:"students"`
		Present  []int64 `json:"present"`
	}
	if !httpapi.Decode(w, r, &in) {
		return
	}
	course, err := strconv.Atoi(r.PathValue("id"))
	if _, derr := time.Parse(time.DateOnly, in.Date); err != nil || derr != nil {
		httpapi.Error(w, http.StatusBadRequest, "invalid class or date")
		return
	}
	if in.Present == nil {
		in.Present = []int64{}
	}
	ctx := r.Context()
	user, _ := auth.UserFrom(ctx)
	var saved int64
	err = pgx.BeginFunc(ctx, h.db, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `
			INSERT INTO session (course_id, class_room_id, session_date, start_time, end_time)
			SELECT course_id, class_room_id, $2::text::date, start_time,
			       start_time + make_interval(mins => duration)
			FROM course
			WHERE course_id = $1 AND is_active AND weekday = extract(isodow FROM $2::text::date)
			  AND $2::text::date <= (now() AT TIME ZONE 'Asia/Colombo')::date
			ON CONFLICT (course_id, session_date) DO NOTHING`, course, in.Date); err != nil {
			return err
		}
		tag, err := tx.Exec(ctx, `
			INSERT INTO attendance (student_id, session_id, marked_by, status)
			SELECT e.student_id, s.session_id, $4,
			       CASE WHEN e.student_id = ANY($5::bigint[]) THEN 'present' ELSE 'absent' END
			FROM enrollment e
			JOIN session s ON s.course_id = e.course_id AND s.session_date = $2::text::date
			WHERE e.course_id = $1 AND s.status <> 'cancelled'
			  AND e.student_id = ANY($3::bigint[]) AND e.enrolled_on <= s.session_date
			  AND (e.left_on IS NULL OR e.left_on >= s.session_date)
			ON CONFLICT (student_id, session_id) DO UPDATE
			SET status = CASE WHEN excluded.status = 'present' AND attendance.status = 'late'
			                   THEN 'late' ELSE excluded.status END, marked_by = excluded.marked_by, marked_at = now()`,
			course, in.Date, in.Students, user.ID, in.Present)
		saved = tag.RowsAffected()
		return err
	})
	switch {
	case err != nil:
		httpapi.DBError(w, err)
	case saved == 0:
		httpapi.Error(w, http.StatusBadRequest, "no class on that date, or no students")
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}
