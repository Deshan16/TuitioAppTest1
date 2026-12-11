package student

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

func (h *Handler) update(w http.ResponseWriter, r *http.Request) {
	var in Student
	if !httpapi.Decode(w, r, &in) {
		return
	}
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	in.ID, in.Name = id, strings.TrimSpace(in.Name)
	if err != nil || in.Name == "" || len(in.Mobiles) == 0 {
		httpapi.Error(w, http.StatusBadRequest, "name and a mobile number are required")
		return
	}
	for _, m := range in.Mobiles {
		if !mobileRe.MatchString(m) {
			httpapi.Error(w, http.StatusBadRequest, "invalid mobile number: "+m)
			return
		}
	}
	ctx := r.Context()
	err = pgx.BeginFunc(ctx, h.store.db, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx,
			`UPDATE student SET student_name = $2, grade_id = $3 WHERE student_id = $1`,
			id, in.Name, in.GradeID)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return pgx.ErrNoRows
		}
		if _, err := tx.Exec(ctx, `DELETE FROM student_mobile_number WHERE student_id = $1`, id); err != nil {
			return err
		}
		for _, m := range in.Mobiles {
			if _, err := tx.Exec(ctx,
				`INSERT INTO student_mobile_number VALUES ($1, $2) ON CONFLICT DO NOTHING`, id, m); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, in)
}
