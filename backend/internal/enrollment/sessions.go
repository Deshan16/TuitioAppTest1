package enrollment

import (
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

var colombo = time.FixedZone("Asia/Colombo", 5*3600+1800)

type sessionRow struct {
	CourseID    int    `json:"course_id"`
	Subject     string `json:"subject"`
	Grade       string `json:"grade"`
	Teacher     string `json:"teacher"`
	Room        string `json:"room"`
	Start       string `json:"start_time"`
	End         string `json:"end_time"`
	Status      string `json:"status"`
	ActualStart string `json:"actual_start"`
	ActualEnd   string `json:"actual_end"`
	Note        string `json:"note"`
	Present     int    `json:"present"`
	Enrolled    int    `json:"enrolled"`
	ExpectedEnd int64  `json:"expected_end"` // unix seconds, 0 until the class starts
	Extra       int    `json:"extra_minutes"`
	Moved       bool   `json:"moved"` // the teacher changed this date's start time
}

// listSessions lists the classes scheduled on a date and how each one stands.
func (h *Handler) listSessions(w http.ResponseWriter, r *http.Request) { h.writeSessions(w, r, nil) }

// writeSessions lists a day's classes, for one teacher or (when nil) for everyone.
func (h *Handler) writeSessions(w http.ResponseWriter, r *http.Request, teacher *int) {
	date := r.URL.Query().Get("date")
	if _, err := time.Parse(time.DateOnly, date); err != nil {
		httpapi.Error(w, http.StatusBadRequest, "date must be YYYY-MM-DD")
		return
	}
	rows, err := h.db.Query(r.Context(), `
		SELECT c.course_id, su.subject_name, g.grade_name, t.teacher_name, cr.class_room_name,
		       to_char(coalesce(s.start_time, c.start_time), 'HH24:MI'),
		       to_char(coalesce(s.end_time, c.start_time + make_interval(mins => c.duration)), 'HH24:MI'),
		       coalesce(s.status, 'scheduled'),
		       coalesce(to_char(s.actual_start_time AT TIME ZONE 'Asia/Colombo', 'HH24:MI'), ''),
		       coalesce(to_char(s.actual_end_time AT TIME ZONE 'Asia/Colombo', 'HH24:MI'), ''),
		       coalesce(s.note, ''),
		       (SELECT count(*) FROM attendance a
		         WHERE a.session_id = s.session_id AND a.status <> 'absent')::int,
		       (SELECT count(*) FROM enrollment e
		         WHERE e.course_id = c.course_id AND e.enrolled_on <= $1::text::date
		           AND (e.left_on IS NULL OR e.left_on >= $1::text::date))::int,
		       coalesce(extract(epoch FROM s.actual_start_time
		         + make_interval(mins => c.duration::int + s.extra_minutes))::bigint, 0),
		       coalesce(s.extra_minutes, 0)::int,
		       coalesce(s.start_time <> c.start_time, false)
		FROM course c
		JOIN subject su USING (subject_id)
		JOIN grade g USING (grade_id)
		JOIN teacher t USING (teacher_id)
		JOIN class_room cr USING (class_room_id)
		LEFT JOIN session s ON s.course_id = c.course_id AND s.session_date = $1::text::date
		WHERE c.is_active AND c.weekday = extract(isodow FROM $1::text::date)
		  AND ($2::int IS NULL OR c.teacher_id = $2)
		ORDER BY coalesce(s.start_time, c.start_time)`, date, teacher)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[sessionRow])
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, list)
}

type contact struct {
	Name    string   `json:"name"`
	Mobiles []string `json:"mobiles"`
}

// contacts lists the students to inform when a class changes.
func (h *Handler) contacts(w http.ResponseWriter, r *http.Request) {
	course, err := strconv.Atoi(r.PathValue("id"))
	date := r.URL.Query().Get("date")
	if _, derr := time.Parse(time.DateOnly, date); err != nil || derr != nil {
		httpapi.Error(w, http.StatusBadRequest, "invalid class or date")
		return
	}
	rows, err := h.db.Query(r.Context(), `
		SELECT st.student_name, array_remove(array_agg(m.mobile_number), NULL)
		FROM enrollment e
		JOIN student st USING (student_id)
		LEFT JOIN student_mobile_number m USING (student_id)
		WHERE e.course_id = $1 AND e.enrolled_on <= $2::text::date
		  AND (e.left_on IS NULL OR e.left_on >= $2::text::date)
		GROUP BY st.student_id ORDER BY st.student_name`, course, date)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[contact])
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, list)
}
