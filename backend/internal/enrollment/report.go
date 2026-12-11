package enrollment

import (
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

type collection struct {
	ID      int64  `json:"id"`
	Time    string `json:"time"`
	Student string `json:"student"`
	Subject string `json:"subject"`
	Kind    string `json:"kind"`
	Amount  int64  `json:"amount_cents"`
	Staff   string `json:"staff"`
	// VoidReason is empty unless the payment was cancelled.
	VoidReason string `json:"void_reason"`
}

// collections lists the payments taken on one day.
func (h *Handler) collections(w http.ResponseWriter, r *http.Request) {
	date := r.URL.Query().Get("date")
	if _, err := time.Parse(time.DateOnly, date); err != nil {
		httpapi.Error(w, http.StatusBadRequest, "date must be YYYY-MM-DD")
		return
	}
	rows, err := h.db.Query(r.Context(), `
		SELECT p.payment_id, to_char(p.paid_at AT TIME ZONE 'Asia/Colombo', 'HH24:MI'),
		       st.student_name, su.subject_name, p.kind, p.amount_cents, sf.username,
		       coalesce(p.void_reason, '')
		FROM payment p
		JOIN student st USING (student_id)
		JOIN course c USING (course_id)
		JOIN subject su USING (subject_id)
		JOIN staff sf ON sf.staff_id = p.received_by
		WHERE (p.paid_at AT TIME ZONE 'Asia/Colombo')::date = $1::text::date
		ORDER BY p.paid_at`, date)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[collection])
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, list)
}
