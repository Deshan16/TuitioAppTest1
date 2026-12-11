package catalog

import (
	"net/http"
	"regexp"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

var mobileRe = regexp.MustCompile(`^(\+94|0)\d{9}$`)

type teacher struct {
	ID      int      `json:"id"`
	Name    string   `json:"name"`
	Mobiles []string `json:"mobiles"`
}

func (h *Handler) listTeachers(w http.ResponseWriter, r *http.Request) {
	rows, err := h.db.Query(r.Context(), `
		SELECT t.teacher_id, t.teacher_name, array_remove(array_agg(m.mobile_number), NULL)
		FROM teacher t LEFT JOIN teacher_mobile_number m USING (teacher_id)
		GROUP BY t.teacher_id ORDER BY t.teacher_name`)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[teacher])
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, list)
}

func (h *Handler) createTeacher(w http.ResponseWriter, r *http.Request) {
	var in teacher
	if !httpapi.Decode(w, r, &in) {
		return
	}
	if in.Name = strings.TrimSpace(in.Name); in.Name == "" {
		httpapi.Error(w, http.StatusBadRequest, "name is required")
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
	err := pgx.BeginFunc(ctx, h.db, func(tx pgx.Tx) error {
		if err := tx.QueryRow(ctx,
			`INSERT INTO teacher (teacher_name) VALUES ($1) RETURNING teacher_id`,
			in.Name).Scan(&in.ID); err != nil {
			return err
		}
		for _, m := range in.Mobiles {
			if _, err := tx.Exec(ctx,
				`INSERT INTO teacher_mobile_number VALUES ($1, $2) ON CONFLICT DO NOTHING`,
				in.ID, m); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusCreated, in)
}
