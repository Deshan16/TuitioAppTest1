package enrollment

import (
	"net/http"
	"strconv"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

func (h *Handler) getSettings(w http.ResponseWriter, r *http.Request) {
	var on bool
	err := h.db.QueryRow(r.Context(), `
		SELECT coalesce((SELECT value = 'true' FROM setting WHERE key = 'auto_end'), false)`).Scan(&on)
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	httpapi.JSON(w, http.StatusOK, map[string]bool{"auto_end": on})
}

func (h *Handler) setAutoEnd(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Enabled bool `json:"enabled"`
	}
	if !httpapi.Decode(w, r, &in) {
		return
	}
	_, err := h.db.Exec(r.Context(), `
		INSERT INTO setting VALUES ('auto_end', $1)
		ON CONFLICT (key) DO UPDATE SET value = excluded.value`, strconv.FormatBool(in.Enabled))
	if err != nil {
		httpapi.DBError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
