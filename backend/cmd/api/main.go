// Command api runs the Potatoes HTTP server.
//
//	go run ./cmd/api           start the server (runs migrations first)
//	go run ./cmd/api openapi   print the OpenAPI spec as JSON (no database needed)
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/danielgtaylor/huma/v2/adapters/humago"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"potatoes/backend/internal/api"
	"potatoes/backend/internal/db"
	"potatoes/backend/internal/db/dbgen"
)

func main() {
	if len(os.Args) > 1 && os.Args[1] == "openapi" {
		if err := printSpec(); err != nil {
			fail(err)
		}
		return
	}
	if err := run(); err != nil {
		fail(err)
	}
}

func fail(err error) {
	slog.Error("fatal", "err", err)
	os.Exit(1)
}

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func run() error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	dbURL := env("DATABASE_URL", "postgres:///potatoes?host=/var/run/postgresql")
	addr := ":" + env("PORT", "8090")
	ownerEmail := env("OWNER_EMAIL", "me@potatoes.local")
	apiToken := os.Getenv("API_TOKEN")
	if apiToken == "" {
		// Never run open on a host: Railway sets RAILWAY_ENVIRONMENT on every deploy.
		if os.Getenv("RAILWAY_ENVIRONMENT") != "" {
			return errors.New("API_TOKEN must be set when deployed")
		}
		slog.Warn("API_TOKEN not set: every endpoint is open (fine for local development)")
	} else if len(apiToken) < 32 {
		return errors.New("API_TOKEN must be at least 32 characters")
	}

	pool, err := db.Connect(ctx, dbURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	if err := db.Migrate(ctx, pool); err != nil {
		return err
	}

	q := dbgen.New(pool)
	ownerID, err := ensureOwner(ctx, q, ownerEmail)
	if err != nil {
		return err
	}

	srv := &http.Server{
		Addr:              addr,
		Handler:           api.NewServer(pool, ownerID, apiToken).Handler(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		slog.Info("listening", "addr", addr, "docs", "http://localhost"+addr+"/docs")
		errCh <- srv.ListenAndServe()
	}()

	select {
	case err := <-errCh:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		slog.Info("shutting down")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return srv.Shutdown(shutdownCtx)
	}
	return nil
}

// ensureOwner finds or creates the single app user until real auth exists.
func ensureOwner(ctx context.Context, q *dbgen.Queries, email string) (uuid.UUID, error) {
	u, err := q.GetUserByEmail(ctx, email)
	if err == nil {
		return u.ID, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, fmt.Errorf("look up owner: %w", err)
	}
	u, err = q.CreateUser(ctx, email)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create owner: %w", err)
	}
	slog.Info("created owner user", "email", email)
	return u.ID, nil
}

func printSpec() error {
	humaAPI := humago.New(http.NewServeMux(), api.Config())
	api.NewServer(nil, uuid.Nil, "").Register(humaAPI)
	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")
	return enc.Encode(humaAPI.OpenAPI())
}
