// Package catalog manages the data courses are built from.
package catalog

import (
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
)

type Handler struct{ db *pgxpool.Pool }

func NewHandler(db *pgxpool.Pool) *Handler { return &Handler{db: db} }

type item struct {
	ID   int    `json:"id"`
	Name string `json:"name"`
}

// Register adds the routes, each protected by the given middleware.
func (h *Handler) Register(mux *http.ServeMux, protect func(http.Handler) http.Handler) {
	route := func(pattern string, f http.HandlerFunc) { mux.Handle(pattern, protect(f)) }

	// Table names are fixed here and never come from the request.
	for path, table := range map[string]string{
		"subjects": "subject", "grades": "grade", "classrooms": "class_room",
	} {
		route("GET /api/v1/"+path, h.listItems(table))
		route("POST /api/v1/"+path, h.createItem(table))
	}
	route("GET /api/v1/teachers", h.listTeachers)
	route("POST /api/v1/teachers", h.createTeacher)
	route("PUT /api/v1/teachers/{id}", h.updateTeacher)
	route("GET /api/v1/courses", h.listCourses)
	route("POST /api/v1/courses", h.createCourse)
}

func (h *Handler) listItems(table string) http.HandlerFunc {
	query := "SELECT " + table + "_id, " + table + "_name FROM " + table + " ORDER BY 2"
	return func(w http.ResponseWriter, r *http.Request) {
		rows, err := h.db.Query(r.Context(), query)
		if err != nil {
			httpapi.DBError(w, err)
			return
		}
		items, err := pgx.CollectRows(rows, pgx.RowToStructByPos[item])
		if err != nil {
			httpapi.DBError(w, err)
			return
		}
		httpapi.JSON(w, http.StatusOK, items)
	}
}

func (h *Handler) createItem(table string) http.HandlerFunc {
	query := "INSERT INTO " + table + " (" + table + "_name) VALUES ($1) RETURNING " + table + "_id"
	return func(w http.ResponseWriter, r *http.Request) {
		var in item
		if !httpapi.Decode(w, r, &in) {
			return
		}
		if in.Name = strings.TrimSpace(in.Name); in.Name == "" {
			httpapi.Error(w, http.StatusBadRequest, "name is required")
			return
		}
		if err := h.db.QueryRow(r.Context(), query, in.Name).Scan(&in.ID); err != nil {
			httpapi.DBError(w, err)
			return
		}
		httpapi.JSON(w, http.StatusCreated, in)
	}
}
