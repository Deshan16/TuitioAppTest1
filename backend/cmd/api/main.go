package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Deshan16/TutionAppTest1/backend/internal/auth"
	"github.com/Deshan16/TutionAppTest1/backend/internal/catalog"
	"github.com/Deshan16/TutionAppTest1/backend/internal/config"
	"github.com/Deshan16/TutionAppTest1/backend/internal/enrollment"
	"github.com/Deshan16/TutionAppTest1/backend/internal/httpapi"
	"github.com/Deshan16/TutionAppTest1/backend/internal/student"
)

func main() {
	if err := run(); err != nil {
		slog.Error("server stopped", "err", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	db, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer db.Close()
	if err := db.Ping(ctx); err != nil {
		return err
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		if err := db.Ping(r.Context()); err != nil {
			httpapi.Error(w, http.StatusServiceUnavailable, "database unavailable")
			return
		}
		httpapi.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	authH := auth.NewHandler(auth.NewStore(db))
	authH.Register(mux)

	students := http.NewServeMux()
	catalog.NewHandler(db).Register(mux, func(h http.Handler) http.Handler {
		return authH.Require(h, "admin", "front_desk")
	})

	enr := enrollment.NewHandler(db)
	enr.Register(mux,
		func(h http.Handler) http.Handler { return authH.Require(h, "admin", "front-desk") },
		func(h http.Handler) http.Handler { return authH.Require(h, "admin") },
	)
	go enr.RunAutoEnd(ctx)
	enr.RegisterTeacher(mux, func(h http.Handler) http.Handler { return authH.Require(h, "teacher") })

	student.NewHandler(student.NewStore(db)).Register(students)
	mux.Handle("/api/v1/students", authH.Require(students, "admin", "front_desk"))
	mux.Handle("/api/v1/students/{id}", authH.Require(students, "admin", "front_desk"))

	srv := &http.Server{
		Addr:         cfg.Addr,
		Handler:      httpapi.CORS(mux),
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 15 * time.Second,
		IdleTimeout:  time.Minute,
	}
	errCh := make(chan error, 1)
	go func() { errCh <- srv.ListenAndServe() }()
	slog.Info("listening", "addr", cfg.Addr)

	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
	}
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}
