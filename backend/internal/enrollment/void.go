package enrollment

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/Deshan16/TutionAppTest1/backend/internal/auth"
	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

// voidPayment cancels a payment but keeps the record of it.
func (h *Handler) voidPayment(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Reason string `json:"reason"`
	}
	if !httpapi.Decode(w, r, &in) {
		return
	}
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	in.Reason = strings.TrimSpace(in.Reason)
	if err != nil || in.Reason == "" {
		httpapi.Error(w, http.StatusBadRequest, "a reason is required")
		return
	}
	user, _ := auth.UserFrom(r.Context())
	tag, err := h.db.Exec(r.Context(), `
		UPDATE payment SET voided_at = now(), voided_by = $2, void_reason = $3
		WHERE payment_id = $1 AND voided_at IS NULL`, id, user.ID, in.Reason)
	switch {
	case err != nil:
		httpapi.DBError(w, err)
	case tag.RowsAffected() == 0:
		httpapi.Error(w, http.StatusConflict, "payment not found or already cancelled")
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}
