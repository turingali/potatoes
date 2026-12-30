// Package api defines the HTTP endpoints. Every endpoint is registered with huma,
// which generates the OpenAPI spec (/openapi.json) and Swagger UI (/docs) from these structs.
package api

import (
	"context"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humago"
	"github.com/jackc/pgx/v5/pgxpool"

	"potatoes/backend/internal/db/dbgen"
)

type Server struct {
	pool *pgxpool.Pool
	q    *dbgen.Queries

	// verifyGoogle checks Google ID tokens; nil disables Google sign-in.
	verifyGoogle GoogleVerifier
	// oauth holds the browser sign-in providers that are set up (Strava, Chess.com), by name.
	oauth map[string]OAuthProvider
	// publicURL is where providers send the browser back: <publicURL>/auth/oauth/{provider}/callback.
	publicURL string
	// shareURL is where shared recipes live: <shareURL>/r/{name-code}. The same server, but it can
	// have a nicer address than publicURL.
	shareURL string
	// photos stores meal photos; nil disables photo uploads.
	photos PhotoStore
	// devAuth enables POST /auth/dev (local development only).
	devAuth bool
	// hideDocs turns off the pages that describe the API.
	hideDocs bool
	// adminPasswordHash is the bcrypt hash of the admin site's password.
	adminPasswordHash []byte
	adminLimiter      loginLimiter
	// admins are the lowercase emails allowed into the admin site (/admin).
	admins map[string]bool
	// activeToday remembers which users were already recorded as active today (user ID -> UTC day).
	activeToday sync.Map
	// media and drafter turn reels into recipes; both nil disables recipe import.
	media      MediaExtractor
	drafter    RecipeDrafter
	importWake chan struct{}
	// foodChecker says which gallery cut-outs are food; nil disables the AI food check.
	foodChecker FoodChecker
	foodChecks  foodCheckCounter
}

type Options struct {
	VerifyGoogle GoogleVerifier
	OAuth        map[string]OAuthProvider
	PublicURL    string
	// ShareURL is the address on shared recipe links; PublicURL if empty.
	ShareURL string
	Photos   PhotoStore
	DevAuth  bool
	// HideDocs turns off /docs and the API's description, for the live server.
	HideDocs bool
	// AdminEmails can sign in to the admin site (/admin).
	AdminEmails []string
	// AdminPasswordHash is the bcrypt hash of the admin site's password (ADMIN_PASSWORD_HASH).
	AdminPasswordHash string
	// Media and Drafter import recipes from reels (needs Photos too for the stills).
	Media   MediaExtractor
	Drafter RecipeDrafter
	// FoodChecker checks the food wall's cut-outs with AI.
	FoodChecker FoodChecker
}

func NewServer(pool *pgxpool.Pool, opts Options) *Server {
	admins := map[string]bool{}
	for _, e := range opts.AdminEmails {
		if e = strings.ToLower(strings.TrimSpace(e)); e != "" {
			admins[e] = true
		}
	}
	if opts.ShareURL == "" {
		opts.ShareURL = opts.PublicURL
	}
	return &Server{
		pool: pool, q: dbgen.New(pool),
		verifyGoogle: opts.VerifyGoogle, oauth: opts.OAuth, publicURL: opts.PublicURL, shareURL: strings.TrimRight(opts.ShareURL, "/"),
		photos: opts.Photos, devAuth: opts.DevAuth, hideDocs: opts.HideDocs, admins: admins,
		adminPasswordHash: []byte(strings.TrimSpace(opts.AdminPasswordHash)),
		media:             opts.Media, drafter: opts.Drafter, importWake: make(chan struct{}, 1),
		foodChecker: opts.FoodChecker,
	}
}

func init() {
	// Every list we return is a non-nil slice, so don't advertise arrays as nullable in the spec.
	huma.DefaultArrayNullable = false
}

// Config is the huma config shared by the HTTP server and the spec generator.
func Config() huma.Config {
	cfg := huma.DefaultConfig("Potatoes API", "0.1.0")
	cfg.Info.Description = "Food tracking: meals, amounts, nutrition and photos."
	cfg.DocsRenderer = huma.DocsRendererSwaggerUI
	// Adds Swagger's "Authorize" button for the API token.
	cfg.Components.SecuritySchemes = map[string]*huma.SecurityScheme{
		"bearer": {Type: "http", Scheme: "bearer", Description: "Session token from /auth/google, /auth/oauth/finish (or /auth/dev locally)."},
	}
	cfg.Security = []map[string][]string{{"bearer": {}}}
	return cfg
}

// Handler builds the router with all endpoints registered.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	api := humago.New(mux, Config())
	s.Register(api)
	// Browser-only redirect target, so it's not part of the OpenAPI spec.
	mux.HandleFunc("GET /auth/oauth/{provider}/callback", s.oauthCallback)
	// The admin website (HTML, cookie sign-in), also outside the spec.
	s.registerAdminSite(mux)
	// Shared recipes: web pages anyone with the link can open.
	s.registerSharedRecipes(mux)
	return logRequests(s.requireSession(mux))
}

// logRequests prints one line per request: method, path, status, duration and client address.
func logRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		slog.Info("request",
			"method", r.Method,
			"path", r.URL.Path,
			"status", rec.status,
			"duration", time.Since(start).Round(time.Millisecond),
			"client", r.RemoteAddr,
		)
	})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(code int) {
	r.status = code
	r.ResponseWriter.WriteHeader(code)
}

func (s *Server) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "health",
		Method:      http.MethodGet,
		Path:        "/health",
		Summary:     "Health check",
		Tags:        []string{"System"},
		Security:    []map[string][]string{},
	}, func(ctx context.Context, _ *struct{}) (*HealthOutput, error) {
		out := &HealthOutput{}
		out.Body.Status = "ok"
		return out, nil
	})

	s.registerAuth(api)
	s.registerGoals(api)
	s.registerOAuth(api)
	s.registerMeals(api)
	s.registerMealPhotos(api)
	s.registerTavern(api)
	s.registerSavedMeals(api)
	s.registerSupplements(api)
	s.registerRecipes(api)
	s.registerFoodCheck(api)
}

type HealthOutput struct {
	Body struct {
		Status string `json:"status" example:"ok"`
	}
}
