// Package api defines the HTTP endpoints. Every endpoint is registered with huma,
// which generates the OpenAPI spec (/openapi.json) and Swagger UI (/docs) from these structs.
package api

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humago"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"potatoes/backend/internal/db/dbgen"
)

type Server struct {
	pool *pgxpool.Pool
	q    *dbgen.Queries

	// ownerID is the single user every request acts as for now.
	// TODO(auth): replace with the user resolved from the request's auth token.
	ownerID uuid.UUID

	// apiToken, when set, is required as a bearer token on every request except /health.
	apiToken string
}

func NewServer(pool *pgxpool.Pool, ownerID uuid.UUID, apiToken string) *Server {
	return &Server{pool: pool, q: dbgen.New(pool), ownerID: ownerID, apiToken: apiToken}
}

func (s *Server) userID(_ context.Context) uuid.UUID {
	return s.ownerID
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
		"bearer": {Type: "http", Scheme: "bearer", Description: "The server's API_TOKEN."},
	}
	cfg.Security = []map[string][]string{{"bearer": {}}}
	return cfg
}

// Handler builds the router with all endpoints registered.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	api := humago.New(mux, Config())
	s.Register(api)
	return logRequests(requireToken(s.apiToken, mux))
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
	}, func(ctx context.Context, _ *struct{}) (*HealthOutput, error) {
		out := &HealthOutput{}
		out.Body.Status = "ok"
		return out, nil
	})

	s.registerMeals(api)
	s.registerSavedMeals(api)
	s.registerSupplements(api)
}

type HealthOutput struct {
	Body struct {
		Status string `json:"status" example:"ok"`
	}
}
