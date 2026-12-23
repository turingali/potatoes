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
	"strings"
	"syscall"
	"time"

	"potatoes/backend/internal/api"
	"potatoes/backend/internal/db"
	"potatoes/backend/internal/reels"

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
	opts := api.Options{
		DevAuth: os.Getenv("DEV_AUTH") == "1",
		// The admin site (/admin): who can sign in, and the bcrypt hash of the password.
		AdminEmails:       strings.Split(os.Getenv("ADMIN_EMAILS"), ","),
		AdminPasswordHash: os.Getenv("ADMIN_PASSWORD_HASH"),
	}
	if h := strings.TrimSpace(opts.AdminPasswordHash); h == "" {
		slog.Warn("ADMIN_PASSWORD_HASH not set: admin sign-in is disabled")
	} else if _, err := bcrypt.Cost([]byte(h)); err != nil {
		return errors.New("ADMIN_PASSWORD_HASH isn't a bcrypt hash; make one with: go run ./cmd/api hash-password")
	}
	if len(googleAudiences) > 0 {
		opts.VerifyGoogle = api.NewGoogleVerifier(googleAudiences)
	} else if onRailway {
		return errors.New("GOOGLE_CLIENT_IDS must be set when deployed")
	} else {
		slog.Warn("GOOGLE_CLIENT_IDS not set: Google sign-in is disabled")
	}
	// Browser sign-in providers; each is enabled once its keys are set.
	opts.PublicURL = publicURL(addr)
	opts.OAuth = map[string]api.OAuthProvider{}
	if id, secret := os.Getenv("STRAVA_CLIENT_ID"), os.Getenv("STRAVA_CLIENT_SECRET"); id != "" && secret != "" {
		opts.OAuth[api.ProviderStrava] = api.Strava{ClientID: id, ClientSecret: secret}
	}
	if id := os.Getenv("CHESSCOM_CLIENT_ID"); id != "" {
		opts.OAuth[api.ProviderChessCom] = api.ChessCom{ClientID: id, ClientSecret: os.Getenv("CHESSCOM_CLIENT_SECRET")}
	}
	for name := range opts.OAuth {
		slog.Info("oauth provider enabled", "provider", name, "callback", opts.PublicURL+"/auth/oauth/"+name+"/callback")
	}

	// Meal photos in Cloudflare R2.
	if acct, bucket := os.Getenv("R2_ACCOUNT_ID"), os.Getenv("R2_BUCKET"); acct != "" && bucket != "" {
		store, err := api.NewR2Store(acct, os.Getenv("R2_ACCESS_KEY_ID"), os.Getenv("R2_SECRET_ACCESS_KEY"), bucket)
		if err != nil {
			return err
		}
		opts.Photos = store
		slog.Info("photo storage: R2", "bucket", bucket)
	} else {
		slog.Warn("R2_ACCOUNT_ID / R2_BUCKET not set: photo uploads are disabled")
	}

	// Recipe import from reels: the media service (download + transcribe) and Claude.
	if mediaURL, key := os.Getenv("MEDIA_URL"), os.Getenv("ANTHROPIC_API_KEY"); mediaURL != "" && key != "" && opts.Photos != nil {
		token := os.Getenv("MEDIA_TOKEN")
		if token == "" {
			return errors.New("MEDIA_TOKEN must be set with MEDIA_URL (the same value on both services)")
		}
		opts.Media = reels.NewMediaClient(mediaURL, token)
		opts.Drafter = reels.NewDrafter()
		slog.Info("recipe import enabled", "media", mediaURL)
	} else {
		slog.Warn("MEDIA_URL / ANTHROPIC_API_KEY / photo storage not set: recipe import is disabled")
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

	server := api.NewServer(pool, opts)
	server.RunRecipeImporter(ctx)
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
		return srv.Shutdown(shutdownCtx)
	}
	return nil
}

// publicURL is this server's address as seen from a phone's browser (for OAuth callbacks).
func publicURL(addr string) string {
	if u := os.Getenv("PUBLIC_URL"); u != "" {
		return strings.TrimRight(u, "/")
	}
	if d := os.Getenv("RAILWAY_PUBLIC_DOMAIN"); d != "" {
		return "https://" + d
	}
	return "http://localhost" + addr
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
