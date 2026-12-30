// Command api runs the Potatoes HTTP server.
//
//	go run ./cmd/api           start the server (runs migrations first)
//	go run ./cmd/api openapi   print the OpenAPI spec as JSON (no database needed)
//	go run ./cmd/api hash-password   make a bcrypt hash for ADMIN_PASSWORD_HASH (asks for the password)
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

	"potatoes/backend/internal/api"
	"potatoes/backend/internal/db"

	"github.com/danielgtaylor/huma/v2/adapters/humago"
	"golang.org/x/crypto/bcrypt"
	"golang.org/x/term"
)

func main() {
	if len(os.Args) > 1 && os.Args[1] == "hash-password" {
		if err := hashPassword(); err != nil {
			fail(err)
		}
		return
	}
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

func run() error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	dbURL := env("DATABASE_URL", "postgres:///potatoes?host=/var/run/postgresql")
	addr := ":" + env("PORT", "8090")

	opts, err := optionsFromEnv(addr)
	if err != nil {
		return err
	}

	pool, err := db.Connect(ctx, dbURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	if err := db.Migrate(ctx, pool); err != nil {
		return err
	}

	server := api.NewServer(pool, opts)
	waitForImporter := server.RunRecipeImporter(ctx)
	srv := &http.Server{
		Addr:              addr,
		Handler:           server.Handler(),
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
		err := srv.Shutdown(shutdownCtx)
		waitForImporter()
		return err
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

// hashPassword asks for a password twice without echoing it and prints its bcrypt hash.
func hashPassword() error {
	read := func(prompt string) ([]byte, error) {
		fmt.Fprint(os.Stderr, prompt)
		pw, err := term.ReadPassword(int(os.Stdin.Fd()))
		fmt.Fprintln(os.Stderr)
		return pw, err
	}
	pw, err := read("Admin password: ")
	if err != nil {
		return err
	}
	if len(pw) < 12 {
		return errors.New("use at least 12 characters")
	}
	again, err := read("Again: ")
	if err != nil {
		return err
	}
	if string(again) != string(pw) {
		return errors.New("the two passwords don't match")
	}
	hash, err := bcrypt.GenerateFromPassword(pw, 12)
	if err != nil {
		return err
	}
	fmt.Fprintln(os.Stderr, "Set this as ADMIN_PASSWORD_HASH on Railway:")
	fmt.Println(string(hash))
	return nil
}
