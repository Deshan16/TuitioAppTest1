package student

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"strings"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

var mobileRe = regexp.MustCompile(`^(\+94|0)\d{9}$`)

type Handler struct{ store *Store }

func NewHandler(s *Store) *Handler { return &Handler{store: s} }

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/v1/students", h.list)
	mux.HandleFunc("POST /api/v1/students", h.create)
	mux.HandleFunc("PUT /api/v1/students/{id}", h.update)
}

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
	students, err := h.store.List(r.Context(), r.URL.Query().Get("q"))
	if err != nil {
		slog.Error("list students", "err", err)
		httpapi.Error(w, http.StatusInternalServerError, "internal error")
		return
	}
	httpapi.JSON(w, http.StatusOK, students)
}

func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
	var in Student
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16)).Decode(&in); err != nil {
		httpapi.Error(w, http.StatusBadRequest, "invalid JSON")
		return
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" || in.GradeID <= 0 {
		httpapi.Error(w, http.StatusBadRequest, "name and grade_id are required")
		return
	}
	if in.Mobiles == nil {
		in.Mobiles = []string{}
	}
	for _, m := range in.Mobiles {
		if !mobileRe.MatchString(m) {
			httpapi.Error(w, http.StatusBadRequest, "invalid mobile number: "+m)
			return
		}
	}
	err := h.store.Create(r.Context(), &in)
	switch {
	case errors.Is(err, ErrUnknownGrade):
		httpapi.Error(w, http.StatusBadRequest, err.Error())
	case err != nil:
		slog.Error("create student", "err", err)
		httpapi.Error(w, http.StatusInternalServerError, "internal error")
	default:
		httpapi.JSON(w, http.StatusCreated, in)
	}
}
