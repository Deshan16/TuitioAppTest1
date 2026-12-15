package catalog

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

// updateTeacher changes a teacher's name and mobile numbers.
func (h *Handler) updateTeacher(w http.ResponseWriter, r *http.Request) {
	var in teacher
	if !httpapi.Decode(w, r, &in) {
		return
	}
	id, err := strconv.Atoi(r.PathValue("id"))
	in.ID, in.Name = id, strings.TrimSpace(in.Name)
	if err != nil || in.Name == "" {
		httpapi.Error(w, http.StatusBadRequest, "a name is required")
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
	ctx := r.Context()
	err = pgx.BeginFunc(ctx, h.db, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `UPDATE teacher SET teacher_name = $2 WHERE teacher_id = $1`, id, in.Name)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return pgx.ErrNoRows
		}
		if _, err := tx.Exec(ctx, `DELETE FROM teacher_mobile_number WHERE teacher_id = $1`, id); err != nil {
			return err
		}
		for _, m := range in.Mobiles {
			if _, err := tx.Exec(ctx,
				`INSERT INTO teacher_mobile_number VALUES ($1, $2) ON CONFLICT DO NOTHING`, id, m); err != nil {
				return err
			}
		}
		return nil
	})
	if errors.Is(err, pgx.ErrNoRows) {
		httpapi.Error(w, http.StatusNotFound, "teacher not found")
		return
	}
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, in)
}
