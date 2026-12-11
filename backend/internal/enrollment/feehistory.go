package enrollment

import (
	"net/http"
	"strconv"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

type courseFee struct {
	FromMonth string `json:"from_month"`
	Monthly   int64  `json:"monthly_fee_cents"`
	Admission int64  `json:"admission_fee_cents"`
}

// listFees returns a course's price history, newest first.
func (h *Handler) listFees(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.Atoi(r.PathValue("id"))
	if err != nil {
		httpapi.Error(w, http.StatusBadRequest, "invalid course id")
		return
	}
	rows, err := h.db.Query(r.Context(), `
		SELECT to_char(from_month, 'YYYY-MM'), monthly_fee_cents, admission_fee_cents
		FROM course_fee WHERE course_id = $1 ORDER BY from_month DESC`, id)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[courseFee])
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, list)
}
