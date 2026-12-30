package main

import (
	"errors"
	"log/slog"
	"os"
	"strings"

	"golang.org/x/crypto/bcrypt"

	"potatoes/backend/internal/api"
	"potatoes/backend/internal/foodcheck"
	"potatoes/backend/internal/reels"
)

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

// optionsFromEnv reads the server's settings from environment variables. A feature whose keys
// aren't set is turned off with a warning; settings that would be unsafe stop the server.
func optionsFromEnv(addr string) (api.Options, error) {
	onRailway := os.Getenv("RAILWAY_ENVIRONMENT") != ""
	opts := api.Options{
		DevAuth:   os.Getenv("DEV_AUTH") == "1",
		HideDocs:  onRailway,
		PublicURL: publicURL(addr),
		ShareURL:  os.Getenv("SHARE_URL"),
		// The admin site (/admin): who can sign in, and the bcrypt hash of the password.
		AdminEmails:       strings.Split(os.Getenv("ADMIN_EMAILS"), ","),
		AdminPasswordHash: os.Getenv("ADMIN_PASSWORD_HASH"),
	}
	if err := checkAdminPassword(opts.AdminPasswordHash); err != nil {
		return opts, err
	}
	if err := setUpGoogle(&opts, onRailway); err != nil {
		return opts, err
	}
	opts.OAuth = browserProviders(opts.PublicURL)
	if err := setUpPhotos(&opts); err != nil {
		return opts, err
	}
	if err := setUpRecipeImport(&opts); err != nil {
		return opts, err
	}
	if key := os.Getenv("OPENAI_API_KEY"); key != "" {
		opts.FoodChecker = foodcheck.New(key)
	} else {
		slog.Warn("OPENAI_API_KEY not set: the food wall can't check what it found")
	}
	if opts.DevAuth {
		if onRailway {
			return opts, errors.New("DEV_AUTH must never be enabled when deployed")
		}
		slog.Warn("DEV_AUTH=1: anyone can sign in by email via /auth/dev (local development only)")
	}
	return opts, nil
}

func checkAdminPassword(hash string) error {
	if h := strings.TrimSpace(hash); h == "" {
		slog.Warn("ADMIN_PASSWORD_HASH not set: admin sign-in is disabled")
	} else if _, err := bcrypt.Cost([]byte(h)); err != nil {
		return errors.New("ADMIN_PASSWORD_HASH isn't a bcrypt hash; make one with: go run ./cmd/api hash-password")
	}
	return nil
}

func setUpGoogle(opts *api.Options, onRailway bool) error {
	// Comma-separated OAuth client IDs whose Google ID tokens we accept (the web client ID).
	var googleAudiences []string
	for _, a := range strings.Split(os.Getenv("GOOGLE_CLIENT_IDS"), ",") {
		if a = strings.TrimSpace(a); a != "" {
			googleAudiences = append(googleAudiences, a)
		}
	}
	if len(googleAudiences) > 0 {
		opts.VerifyGoogle = api.NewGoogleVerifier(googleAudiences)
	} else if onRailway {
		return errors.New("GOOGLE_CLIENT_IDS must be set when deployed")
	} else {
		slog.Warn("GOOGLE_CLIENT_IDS not set: Google sign-in is disabled")
	}
	return nil
}

// browserProviders are the browser sign-in providers; each is enabled once its keys are set.
func browserProviders(publicURL string) map[string]api.OAuthProvider {
	providers := map[string]api.OAuthProvider{}
	if id, secret := os.Getenv("STRAVA_CLIENT_ID"), os.Getenv("STRAVA_CLIENT_SECRET"); id != "" && secret != "" {
		providers[api.ProviderStrava] = api.Strava{ClientID: id, ClientSecret: secret}
	}
	if id := os.Getenv("CHESSCOM_CLIENT_ID"); id != "" {
		providers[api.ProviderChessCom] = api.ChessCom{ClientID: id, ClientSecret: os.Getenv("CHESSCOM_CLIENT_SECRET")}
	}
	for name := range providers {
		slog.Info("oauth provider enabled", "provider", name, "callback", publicURL+"/auth/oauth/"+name+"/callback")
	}
	return providers
}

// setUpPhotos stores photos in Cloudflare R2.
func setUpPhotos(opts *api.Options) error {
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
	return nil
}

// setUpRecipeImport connects the media service (download + transcribe) and Claude. It needs
// photo storage, so it comes after setUpPhotos.
func setUpRecipeImport(opts *api.Options) error {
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
