package enrollment

import (
	"net/http"
	"strconv"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

type courseOption struct {
	ID       int     `json:"id"`
	Subject  string  `json:"subject"`
	Grade    string  `json:"grade"`
	Teacher  string  `json:"teacher"`
	Weekday  int     `json:"weekday"`
	Start    string  `json:"start_time"`
	Duration int     `json:"duration"`
	Room     string  `json:"room"`
	LeftOn   *string `json:"left_on"`
}

// listCourses lists all active courses, or one student's when the path has an id.
// A class the student left stays listed through the next month so fees can be paid.
func (h *Handler) listCourses(w http.ResponseWriter, r *http.Request) {
	var student *int64
	if v := r.PathValue("id"); v != "" {
		id, err := strconv.ParseInt(v, 10, 64)
		if err != nil {
			httpapi.Error(w, http.StatusBadRequest, "invalid student id")
			return
		}
		student = &id
	}
	rows, err := h.db.Query(r.Context(), `
		SELECT c.course_id, s.subject_name, g.grade_name, t.teacher_name, c.weekday,
		       to_char(c.start_time, 'HH24:MI'), c.duration, cr.class_room_name,
		       to_char(e.left_on, 'YYYY-MM-DD')
		FROM course c
		JOIN subject s USING (subject_id)
		JOIN grade g USING (grade_id)
		JOIN teacher t USING (teacher_id)
		JOIN class_room cr USING (class_room_id)
		LEFT JOIN enrollment e ON e.course_id = c.course_id AND e.student_id = $1::bigint
		WHERE c.is_active AND ($1::bigint IS NULL OR (e.student_id IS NOT NULL AND (e.left_on IS NULL
		  OR e.left_on >= date_trunc('month', now() AT TIME ZONE 'Asia/Colombo') - interval '1 month')))
		ORDER BY c.weekday, c.start_time`, student)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[courseOption])
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, list)
}

// leave ends an enrollment. History and payments are kept.
func (h *Handler) leave(w http.ResponseWriter, r *http.Request) {
	tag, err := h.db.Exec(r.Context(), `
		UPDATE enrollment
		SET left_on = greatest(enrolled_on, (now() AT TIME ZONE 'Asia/Colombo')::date)
		WHERE student_id = $1::text::bigint AND course_id = $2::text::integer AND left_on IS NULL`,
		r.PathValue("id"), r.PathValue("course"))
	switch {
	case err != nil:
		httpapi.DBError(w, err)
	case tag.RowsAffected() == 0:
		httpapi.Error(w, http.StatusNotFound, "not enrolled")
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}
