package enrollment

import (
	"net/http"
	"slices"
	"strconv"

	"github.com/Deshan16/TutionAppTest1/backend/internal/auth"
	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

// RegisterTeacher adds the endpoints the teacher app uses. Teachers see and change only their own classes.
func (h *Handler) RegisterTeacher(mux *http.ServeMux, teacher middleware) {
	mux.Handle("GET /api/v1/teacher/sessions", teacher(http.HandlerFunc(h.teacherSessions)))
	mux.Handle("POST /api/v1/teacher/courses/{id}/sessions/{date}", teacher(http.HandlerFunc(h.teacherAction)))
}

func (h *Handler) teacherOf(r *http.Request) (int, bool) {
	user, _ := auth.UserFrom(r.Context())
	var id *int
	if err := h.db.QueryRow(r.Context(), `SELECT teacher_id FROM staff WHERE staff_id = $1`,
		user.ID).Scan(&id); err != nil || id == nil {
		return 0, false
	}
	return *id, true
}

func (h *Handler) teacherSessions(w http.ResponseWriter, r *http.Request) {
	id, ok := h.teacherOf(r)
	if !ok {
		httpapi.Error(w, http.StatusForbidden, "this account is not linked to a teacher")
		return
	}
	h.writeSessions(w, r, &id)
}

func (h *Handler) teacherAction(w http.ResponseWriter, r *http.Request) {
	teacher, ok := h.teacherOf(r)
	if !ok {
		httpapi.Error(w, http.StatusForbidden, "this account is not linked to a teacher")
		return
	}
	var in actionInput
	if !httpapi.Decode(w, r, &in) {
		return
	}
	// Cancelling needs the front desk, who also tell the parents.
	if !slices.Contains([]string{"start", "end", "extend", "reschedule"}, in.Action) {
		httpapi.Error(w, http.StatusForbidden, "teachers cannot do that; ask the front desk")
		return
	}
	course, err := strconv.Atoi(r.PathValue("id"))
	var mine bool
	if err == nil {
		err = h.db.QueryRow(r.Context(), `SELECT EXISTS (SELECT 1 FROM course
			WHERE course_id = $1 AND teacher_id = $2)`, course, teacher).Scan(&mine)
	}
	if err != nil || !mine {
		httpapi.Error(w, http.StatusForbidden, "that is not your class")
		return
	}
	writeActionResult(w, h.applyAction(r.Context(), course, r.PathValue("date"), in))
}
