// Command api runs the Potatoes HTTP server.
//
//	go run ./cmd/api           start the server (runs migrations first)
//	go run ./cmd/api openapi   print the OpenAPI spec as JSON (no database needed)
package main

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"potatoes/backend/internal/api"
	"potatoes/backend/internal/db"

	"github.com/danielgtaylor/huma/v2/adapters/humago"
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
	onRailway := os.Getenv("RAILWAY_ENVIRONMENT") != ""

	// Comma-separated OAuth client IDs whose Google ID tokens we accept (the web client ID).
	var googleAudiences []string
	for _, a := range strings.Split(os.Getenv("GOOGLE_CLIENT_IDS"), ",") {
		if a = strings.TrimSpace(a); a != "" {
			googleAudiences = append(googleAudiences, a)
		}
	}
	opts := api.Options{DevAuth: os.Getenv("DEV_AUTH") == "1"}
	if len(googleAudiences) > 0 {
		opts.VerifyGoogle = api.NewGoogleVerifier(googleAudiences)
	} else if onRailway {
		return errors.New("GOOGLE_CLIENT_IDS must be set when deployed")
	} else {
		slog.Warn("GOOGLE_CLIENT_IDS not set: Google sign-in is disabled")
	}
	if opts.DevAuth {
		if onRailway {
			return errors.New("DEV_AUTH must never be enabled when deployed")
		}
		slog.Warn("DEV_AUTH=1: anyone can sign in by email via /auth/dev (local development only)")
	}

	pool, err := db.Connect(ctx, dbURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	if err := db.Migrate(ctx, pool); err != nil {
		return err
	}

	srv := &http.Server{
		Addr:              addr,
		Handler:           api.NewServer(pool, opts).Handler(),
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

func printSpec() error {
	humaAPI := humago.New(http.NewServeMux(), api.Config())
	api.NewServer(nil, api.Options{}).Register(humaAPI)
	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")
	return enc.Encode(humaAPI.OpenAPI())
}
