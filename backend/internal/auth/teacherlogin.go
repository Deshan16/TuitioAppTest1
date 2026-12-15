package auth

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

// Teacher logins are managed from the Teachers screen, apart from office staff accounts.
type teacherLogin struct {
	HasLogin bool   `json:"has_login"`
	Username string `json:"username"`
	Active   bool   `json:"active"`
}

func (h *Handler) getTeacherLogin(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.Atoi(r.PathValue("id"))
	if err != nil {
		httpapi.Error(w, http.StatusBadRequest, "invalid teacher id")
		return
	}
	var out teacherLogin
	err = h.store.db.QueryRow(r.Context(),
		`SELECT username, is_active FROM staff WHERE teacher_id = $1`, id).Scan(&out.Username, &out.Active)
	if errors.Is(err, pgx.ErrNoRows) {
		httpapi.JSON(w, http.StatusOK, out)
		return
	}
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	out.HasLogin = true
	httpapi.JSON(w, http.StatusOK, out)
}

func (h *Handler) createTeacherLogin(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if !httpapi.Decode(w, r, &in) {
		return
	}
	id, err := strconv.Atoi(r.PathValue("id"))
	in.Username = strings.TrimSpace(in.Username)
	if err != nil || in.Username == "" || !validPassword(in.Password) {
		httpapi.Error(w, http.StatusBadRequest, "need a username and a password of 10-72 characters")
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err == nil {
		_, err = h.store.db.Exec(r.Context(), `
			INSERT INTO staff (username, password_hash, role, teacher_id) VALUES ($1, $2, 'teacher', $3)`,
			in.Username, string(hash), id)
	}
	if err != nil {
		httpapi.DBError(w, err) // 409 if the username or this teacher's login already exists
		return
	}
	w.WriteHeader(http.StatusCreated)
}

// updateTeacherLogin resets a teacher's password or enables/disables their login.
func (h *Handler) updateTeacherLogin(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Password *string `json:"password"`
		Active   *bool   `json:"active"`
	}
	if !httpapi.Decode(w, r, &in) {
		return
	}
	id, err := strconv.Atoi(r.PathValue("id"))
	if err != nil {
		httpapi.Error(w, http.StatusBadRequest, "invalid teacher id")
		return
	}
	var hash *string
	if in.Password != nil {
		if !validPassword(*in.Password) {
			httpapi.Error(w, http.StatusBadRequest, "password must be 10-72 characters")
			return
		}
		b, err := bcrypt.GenerateFromPassword([]byte(*in.Password), bcrypt.DefaultCost)
		if err != nil {
			httpapi.DBError(w, err)
			return
		}
		s := string(b)
		hash = &s
	}
	ctx := r.Context()
	err = pgx.BeginFunc(ctx, h.store.db, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `
			UPDATE staff SET password_hash = coalesce($2, password_hash), is_active = coalesce($3, is_active)
			WHERE teacher_id = $1`, id, hash, in.Active)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return pgx.ErrNoRows
		}
		// Sign the teacher out of every phone.
		_, err = tx.Exec(ctx, `DELETE FROM staff_token
			WHERE staff_id = (SELECT staff_id FROM staff WHERE teacher_id = $1)`, id)
		return err
	})
	if errors.Is(err, pgx.ErrNoRows) {
		httpapi.Error(w, http.StatusNotFound, "this teacher has no login yet")
		return
	}
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
