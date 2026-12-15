// Package enrollment handles enrollment, attendance, fees and payments.
package enrollment

import (
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

type Handler struct{ db *pgxpool.Pool }

func NewHandler(db *pgxpool.Pool) *Handler { return &Handler{db: db} }

type middleware = func(http.Handler) http.Handler

// Register adds the routes. Only admins may change fees.
func (h *Handler) Register(mux *http.ServeMux, staff, admin middleware) {
	mux.Handle("GET /api/v1/course-options", staff(http.HandlerFunc(h.listCourses)))
	mux.Handle("GET /api/v1/students/{id}/courses", staff(http.HandlerFunc(h.listCourses)))
	mux.Handle("DELETE /api/v1/students/{id}/courses/{course}", staff(http.HandlerFunc(h.leave)))
	mux.Handle("POST /api/v1/payments/{id}/void", admin(http.HandlerFunc(h.voidPayment)))
	mux.Handle("GET /api/v1/reports/collections", admin(http.HandlerFunc(h.collections)))
	mux.Handle("GET /api/v1/courses/{id}/roll", staff(http.HandlerFunc(h.getRoll)))
	mux.Handle("POST /api/v1/courses/{id}/roll", staff(http.HandlerFunc(h.saveRoll)))
	mux.Handle("GET /api/v1/reports/unpaid", staff(http.HandlerFunc(h.unpaid)))
	mux.Handle("GET /api/v1/sessions", staff(http.HandlerFunc(h.listSessions)))
	mux.Handle("POST /api/v1/courses/{id}/sessions/{date}", staff(http.HandlerFunc(h.sessionAction)))
	mux.Handle("GET /api/v1/courses/{id}/contacts", staff(http.HandlerFunc(h.contacts)))
	mux.Handle("POST /api/v1/courses/{id}/sessions/{date}/checkin", staff(http.HandlerFunc(h.sessionCheckIn)))
	mux.Handle("GET /api/v1/courses/{id}/students", staff(http.HandlerFunc(h.classStudents)))
	mux.Handle("GET /api/v1/settings", staff(http.HandlerFunc(h.getSettings)))
	mux.Handle("PUT /api/v1/settings/auto-end", admin(http.HandlerFunc(h.setAutoEnd)))
	mux.Handle("POST /api/v1/checkins", staff(http.HandlerFunc(h.checkIn)))
	mux.Handle("POST /api/v1/enrollments", staff(http.HandlerFunc(h.enroll)))
	mux.Handle("POST /api/v1/attendance", staff(http.HandlerFunc(h.markAttendance)))
	mux.Handle("GET /api/v1/fees", staff(http.HandlerFunc(h.getFees)))
	mux.Handle("POST /api/v1/payments", staff(http.HandlerFunc(h.pay)))
	mux.Handle("GET /api/v1/courses/{id}/fees", admin(http.HandlerFunc(h.listFees)))
	mux.Handle("PUT /api/v1/courses/{id}/fees", admin(http.HandlerFunc(h.setFees)))
}

type ref struct {
	StudentID int64 `json:"student_id"`
	CourseID  int   `json:"course_id"`
}

func (h *Handler) enroll(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ref
		EnrolledOn string `json:"enrolled_on"` // optional, YYYY-MM-DD
	}
	if !httpapi.Decode(w, r, &in) {
		return
	}
	if in.EnrolledOn != "" {
		if _, err := time.Parse(time.DateOnly, in.EnrolledOn); err != nil {
			httpapi.Error(w, http.StatusBadRequest, "enrolled_on must be YYYY-MM-DD")
			return
		}
	}
	tag, err := h.db.Exec(r.Context(), `
		INSERT INTO enrollment (student_id, course_id, enrolled_on)
		VALUES ($1, $2, coalesce(nullif($3, '')::date, (now() AT TIME ZONE 'Asia/Colombo')::date))
		ON CONFLICT (student_id, course_id) DO UPDATE SET left_on = NULL
		WHERE enrollment.left_on IS NOT NULL`,
		in.StudentID, in.CourseID, in.EnrolledOn)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	if tag.RowsAffected() == 0 {
		httpapi.Error(w, http.StatusConflict, "already enrolled")
		return
	}
	httpapi.JSON(w, http.StatusCreated, in)
}

func (h *Handler) setFees(w http.ResponseWriter, r *http.Request) {
	var in struct {
		FromMonth string `json:"from_month"` // YYYY-MM
		Monthly   int64  `json:"monthly_fee_cents"`
		Admission int64  `json:"admission_fee_cents"`
	}
	if !httpapi.Decode(w, r, &in) {
		return
	}
	id, idErr := strconv.Atoi(r.PathValue("id"))
	month, monthErr := time.Parse("2006-01", in.FromMonth)
	if idErr != nil || monthErr != nil || in.Monthly < 0 || in.Admission < 0 {
		httpapi.Error(w, http.StatusBadRequest, "invalid course, month or amount")
		return
	}
	_, err := h.db.Exec(r.Context(), `
		INSERT INTO course_fee VALUES ($1, $2, $3, $4)
		ON CONFLICT (course_id, from_month) DO UPDATE
		SET monthly_fee_cents = excluded.monthly_fee_cents,
		    admission_fee_cents = excluded.admission_fee_cents`,
		id, month, in.Monthly, in.Admission)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
