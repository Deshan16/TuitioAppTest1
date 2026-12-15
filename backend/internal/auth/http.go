package auth

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"slices"
	"strings"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

type ctxKey struct{}

type Handler struct{ store *Store }

func NewHandler(s *Store) *Handler { return &Handler{store: s} }

func (h *Handler) Register(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/v1/auth/login", h.login)
	mux.Handle("GET /api/v1/teachers/{id}/login", h.Require(http.HandlerFunc(h.getTeacherLogin), "admin"))
	mux.Handle("POST /api/v1/teachers/{id}/login", h.Require(http.HandlerFunc(h.createTeacherLogin), "admin"))
	mux.Handle("PUT /api/v1/teachers/{id}/login", h.Require(http.HandlerFunc(h.updateTeacherLogin), "admin"))
	mux.Handle("GET /api/v1/staff", h.Require(http.HandlerFunc(h.listStaff), "admin"))
	mux.Handle("POST /api/v1/staff", h.Require(http.HandlerFunc(h.createStaff), "admin"))
	mux.Handle("PUT /api/v1/staff/{id}", h.Require(http.HandlerFunc(h.updateStaff), "admin"))
	mux.Handle("POST /api/v1/auth/logout", h.Require(http.HandlerFunc(h.logout)))
	mux.Handle("GET /api/v1/auth/me", h.Require(http.HandlerFunc(h.me)))
}

// Require allows only logged-in users with one of the roles (any role if none given).
func (h *Handler) Require(next http.Handler, roles ...string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		u, err := h.store.UserByToken(r.Context(), bearer(r))
		if err != nil {
			fail(w, err)
			return
		}
		if len(roles) > 0 && !slices.Contains(roles, u.Role) {
			httpapi.Error(w, http.StatusForbidden, "not allowed")
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), ctxKey{}, u)))
	})
}

func (h *Handler) login(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&in); err != nil {
		httpapi.Error(w, http.StatusBadRequest, "invalid JSON")
		return
	}
	token, err := h.store.Login(r.Context(), in.Username, in.Password)
	if err != nil {
		fail(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, map[string]string{"token": token})
}

func (h *Handler) logout(w http.ResponseWriter, r *http.Request) {
	if err := h.store.Logout(r.Context(), bearer(r)); err != nil {
		fail(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) me(w http.ResponseWriter, r *http.Request) {
	httpapi.JSON(w, http.StatusOK, r.Context().Value(ctxKey{}))
}

func bearer(r *http.Request) string {
	t, _ := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	return t
}

func fail(w http.ResponseWriter, err error) {
	if errors.Is(err, ErrUnauthorized) {
		httpapi.Error(w, http.StatusUnauthorized, err.Error())
		return
	}
	slog.Error("auth", "err", err)
	httpapi.Error(w, http.StatusInternalServerError, "internal error")
}
