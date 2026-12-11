// Package auth handles staff login, tokens and roles.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
)

const tokenTTL = 12 * time.Hour

var ErrUnauthorized = errors.New("invalid credentials or token")

// dummyHash keeps login timing similar when the username does not exist.
var dummyHash, _ = bcrypt.GenerateFromPassword([]byte("dummy-password"), bcrypt.DefaultCost)

type User struct {
	ID       int    `json:"id"`
	Username string `json:"username"`
	Role     string `json:"role"`
}

type Store struct{ db *pgxpool.Pool }

func NewStore(db *pgxpool.Pool) *Store { return &Store{db: db} }

func (s *Store) Login(ctx context.Context, username, password string) (string, error) {
	var id int
	var hash string
	err := s.db.QueryRow(ctx,
		`SELECT staff_id, password_hash FROM staff WHERE username = $1 AND is_active`, username).Scan(&id, &hash)
	if errors.Is(err, pgx.ErrNoRows) {
		_ = bcrypt.CompareHashAndPassword(dummyHash, []byte(password))
		return "", ErrUnauthorized
	}
	if err != nil {
		return "", err
	}
	if bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) != nil {
		return "", ErrUnauthorized
	}
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	token := hex.EncodeToString(raw)
	_, err = s.db.Exec(ctx, `INSERT INTO staff_token VALUES ($1, $2, $3)`,
		hashToken(token), id, time.Now().Add(tokenTTL))
	return token, err
}

func (s *Store) UserByToken(ctx context.Context, token string) (User, error) {
	var u User
	err := s.db.QueryRow(ctx, `
		SELECT s.staff_id, s.username, s.role
		FROM staff_token t JOIN staff s USING (staff_id)
		WHERE t.token_hash = $1 AND t.expires_at > now() AND s.is_active`,
		hashToken(token)).Scan(&u.ID, &u.Username, &u.Role)
	if errors.Is(err, pgx.ErrNoRows) {
		return u, ErrUnauthorized
	}
	return u, err
}

func (s *Store) Logout(ctx context.Context, token string) error {
	_, err := s.db.Exec(ctx, `DELETE FROM staff_token WHERE token_hash = $1`, hashToken(token))
	return err
}

// Only the hash is stored, so a leaked database does not leak usable tokens.
func hashToken(t string) []byte {
	sum := sha256.Sum256([]byte(t))
	return sum[:]
}
