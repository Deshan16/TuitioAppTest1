// Command createadmin creates an admin account.
package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"os"

	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
	"golang.org/x/term"

	"github.com/Deshan16/TutionAppTest1/backend/internal/config"
)

func main() {
	username := flag.String("username", "admin", "admin username")
	flag.Parse()

	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}
	fmt.Print("Password (10-72 characters): ")
	pw, err := term.ReadPassword(int(os.Stdin.Fd()))
	fmt.Println()
	if err != nil || len(pw) < 10 || len(pw) > 72 {
		log.Fatal("password must be 10-72 characters")
	}
	hash, err := bcrypt.GenerateFromPassword(pw, bcrypt.DefaultCost)
	if err != nil {
		log.Fatal(err)
	}
	ctx := context.Background()
	db, err := pgx.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close(ctx)
	if _, err := db.Exec(ctx,
		`INSERT INTO staff (username, password_hash, role) VALUES ($1, $2, 'admin')`,
		*username, string(hash)); err != nil {
		log.Fatal(err)
	}
	fmt.Println("created admin", *username)
}
