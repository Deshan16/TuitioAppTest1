package catalog

import (
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

type course struct {
	ID          int    `json:"id"`
	SubjectID   int    `json:"subject_id"`
	GradeID     int    `json:"grade_id"`
	TeacherID   int    `json:"teacher_id"`
	ClassRoomID int    `json:"class_room_id"`
	StartTime   string `json:"start_time"` // "HH:MM"
	Duration    int    `json:"duration"`   // minutes
	Weekday     int    `json:"weekday"`    // 1 = Monday
}

func (h *Handler) listCourses(w http.ResponseWriter, r *http.Request) {
	rows, err := h.db.Query(r.Context(), `
		SELECT course_id, subject_id, grade_id, teacher_id, class_room_id,
		       to_char(start_time, 'HH24:MI'), duration, weekday
		FROM course WHERE is_active ORDER BY weekday, start_time`)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[course])
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, list)
}

func (h *Handler) createCourse(w http.ResponseWriter, r *http.Request) {
	var in course
	if !httpapi.Decode(w, r, &in) {
		return
	}
	if _, err := time.Parse("15:04", in.StartTime); err != nil ||
		in.Duration < 1 || in.Duration > 720 || in.Weekday < 1 || in.Weekday > 7 {
		httpapi.Error(w, http.StatusBadRequest, "check start_time (HH:MM), duration (1-720) and weekday (1-7)")
		return
	}
	err := h.db.QueryRow(r.Context(), `
		INSERT INTO course (subject_id, grade_id, teacher_id, class_room_id, start_time, duration, weekday)
		VALUES ($1, $2, $3, $4, $5::text::time, $6, $7) RETURNING course_id`,
		in.SubjectID, in.GradeID, in.TeacherID, in.ClassRoomID,
		in.StartTime, in.Duration, in.Weekday).Scan(&in.ID)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusCreated, in)
}
