package student

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

var ErrUnknownGrade = errors.New("grade does not exist")

type Student struct {
	ID      int64    `json:"id"`
	Name    string   `json:"name"`
	GradeID int      `json:"grade_id"`
	Mobiles []string `json:"mobiles"`
}

type Store struct{ db *pgxpool.Pool }

func NewStore(db *pgxpool.Pool) *Store { return &Store{db: db} }

// Create saves the student and their numbers in one transaction.
func (s *Store) Create(ctx context.Context, st *Student) error {
	err := pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		if err := tx.QueryRow(ctx,
			`INSERT INTO student (student_name, grade_id) VALUES ($1, $2) RETURNING student_id`,
			st.Name, st.GradeID).Scan(&st.ID); err != nil {
			return err
		}
		for _, m := range st.Mobiles {
			if _, err := tx.Exec(ctx,
				`INSERT INTO student_mobile_number VALUES ($1, $2) ON CONFLICT DO NOTHING`,
				st.ID, m); err != nil {
				return err
			}
		}
		return nil
	})
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23503" { // foreign_key_violation
		return ErrUnknownGrade
	}
	return err
}

func (s *Store) List(ctx context.Context, search string) ([]Student, error) {
	rows, err := s.db.Query(ctx, `
		SELECT s.student_id, s.student_name, s.grade_id,
		       array_remove(array_agg(m.mobile_number), NULL)
		FROM student s LEFT JOIN student_mobile_number m USING (student_id)
		WHERE s.student_name ILIKE '%' || $1 || '%'
		GROUP BY s.student_id
		ORDER BY s.student_name
		LIMIT 100`, search)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByPos[Student])
}
