package httpapi

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"github.com/jackc/pgx/v5/pgconn"
)

// Decode reads a small JSON body, replying 400 if it is invalid.
func Decode(w http.ResponseWriter, r *http.Request, v any) bool {
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16)).Decode(v); err != nil {
		Error(w, http.StatusBadRequest, "invalid JSON")
		return false
	}
	return true
}

// DBError turns database constraint violations into useful responses.
func DBError(w http.ResponseWriter, err error) {
	var pg *pgconn.PgError
	if errors.As(err, &pg) {
		switch pg.Code {
		case "23505":
			Error(w, http.StatusConflict, "already exists")
			return
		case "23P01":
			Error(w, http.StatusConflict, "teacher or classroom is already booked at that time")
			return
		case "23503":
			Error(w, http.StatusBadRequest, "referenced record does not exist")
			return
		case "23514":
			Error(w, http.StatusBadRequest, "value not allowed")
			return
		}
	}
	slog.Error("database", "err", err)
	Error(w, http.StatusInternalServerError, "internal error")
}
