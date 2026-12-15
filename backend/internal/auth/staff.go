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

type account struct {
	ID       int    `json:"id"`
	Username string `json:"username"`
	Role     string `json:"role"`
	Active   bool   `json:"active"`
}

func validPassword(p string) bool { return len(p) >= 10 && len(p) <= 72 }

func (h *Handler) listStaff(w http.ResponseWriter, r *http.Request) {
	rows, err := h.store.db.Query(r.Context(),
		`SELECT staff_id, username, role, is_active FROM staff WHERE role <> 'teacher' ORDER BY username`)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[account])
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, list)
}

// createStaff adds office accounts. Teacher logins come with the mobile app.
func (h *Handler) createStaff(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Username string `json:"username"`
		Password string `json:"password"`
		Role     string `json:"role"`
	}
	if !httpapi.Decode(w, r, &in) {
		return
	}
	in.Username = strings.TrimSpace(in.Username)
	if in.Username == "" || !validPassword(in.Password) || (in.Role != "admin" && in.Role != "front_desk") {
		httpapi.Error(w, http.StatusBadRequest, "need a username, a role and a password of 10-72 characters")
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err == nil {
		_, err = h.store.db.Exec(r.Context(),
			`INSERT INTO staff (username, password_hash, role) VALUES ($1, $2, $3)`,
			in.Username, string(hash), in.Role)
	}
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	w.WriteHeader(http.StatusCreated)
}

// updateStaff changes a password or enables/disables an account.
func (h *Handler) updateStaff(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Password *string `json:"password"`
		Active   *bool   `json:"active"`
	}
	if !httpapi.Decode(w, r, &in) {
		return
	}
	id, err := strconv.Atoi(r.PathValue("id"))
	if err != nil {
		httpapi.Error(w, http.StatusBadRequest, "invalid staff id")
		return
	}
	if me, _ := UserFrom(r.Context()); me.ID == id && in.Active != nil && !*in.Active {
		httpapi.Error(w, http.StatusBadRequest, "you cannot disable your own account")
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
			UPDATE staff SET password_hash = coalesce($2, password_hash),
			                 is_active = coalesce($3, is_active)
			WHERE staff_id = $1 AND role <> 'teacher'`, id, hash, in.Active)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return pgx.ErrNoRows
		}
		// Sign the account out everywhere.
		_, err = tx.Exec(ctx, `DELETE FROM staff_token WHERE staff_id = $1`, id)
		return err
	})
	if errors.Is(err, pgx.ErrNoRows) {
		httpapi.Error(w, http.StatusNotFound, "no such staff account")
		return
	}
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
