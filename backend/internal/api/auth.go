package api

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"log/slog"
	"net/http"
	"net/mail"
	"strings"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"google.golang.org/api/idtoken"

	"potatoes/backend/internal/db/dbgen"
)

// ---- Request auth ----

type ctxKey int

const (
	userIDKey ctxKey = iota
	sessionIDKey
)

// requireSession resolves `Authorization: Bearer <session token>` to a user for every
// endpoint except the public ones (health, docs, sign-in). The bare root is a page about the app.
func (s *Server) requireSession(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			renderShared(w, http.StatusOK, sharedPage{Nonce: shareHeaders(w), Home: true})
			return
		}
		if s.hideDocs && isDocs(r.URL.Path) {
			http.NotFound(w, r)
			return
		}
		if isPublic(r.URL.Path) {
			next.ServeHTTP(w, r)
			return
		}
		token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || token == "" {
			unauthorized(w, "Sign in to continue.")
			return
		}
		sess, err := s.q.GetActiveSession(r.Context(), hashToken(token))
		if errors.Is(err, pgx.ErrNoRows) {
			unauthorized(w, "Your session has expired. Sign in again.")
			return
		}
		if err != nil {
			slog.Error("session lookup", "err", err)
			http.Error(w, "internal error", http.StatusInternalServerError)
			return
		}
		// Refresh the sliding expiry at most hourly, not on every request.
		if time.Since(sess.LastUsedAt) > time.Hour {
			if err := s.q.TouchSession(r.Context(), sess.ID); err != nil {
				slog.Warn("touch session", "err", err)
			}
		}
		s.recordActivity(r.Context(), sess.UserID)
		ctx := context.WithValue(r.Context(), userIDKey, sess.UserID)
		ctx = context.WithValue(ctx, sessionIDKey, sess.ID)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// userID is the signed-in user for this request. requireSession guarantees it's set on
// every non-public route.
func (s *Server) userID(ctx context.Context) uuid.UUID {
	id, _ := ctx.Value(userIDKey).(uuid.UUID)
	return id
}

func isPublic(path string) bool {
	switch path {
	case "/health", "/auth/google", "/auth/dev", "/auth/providers":
		return true
	}
	// Browser sign-in: start, provider callback, finish. The admin site checks its own cookie session.
	return isDocs(path) || strings.HasPrefix(path, "/auth/oauth/") ||
		path == "/admin" || strings.HasPrefix(path, "/admin/") ||
		strings.HasPrefix(path, "/r/") // shared recipes
}

// isDocs says whether this describes the API, for developers.
func isDocs(path string) bool {
	return path == "/docs" || strings.HasPrefix(path, "/openapi") || strings.HasPrefix(path, "/schemas/")
}

func unauthorized(w http.ResponseWriter, detail string) {
	w.Header().Set("Content-Type", "application/problem+json")
	w.Header().Set("WWW-Authenticate", `Bearer realm="potatoes"`)
	w.WriteHeader(http.StatusUnauthorized)
	_, _ = w.Write([]byte(`{"title":"Unauthorized","status":401,"detail":"` + detail + `"}`))
}

// ---- Sessions ----

// newSession returns a random token for the client and stores only its hash.
func (s *Server) newSession(ctx context.Context, userID uuid.UUID) (string, error) {
	token := randomToken()
	s.deleteExpiredSessions(ctx, userID)
	if err := s.q.CreateSession(ctx, dbgen.CreateSessionParams{UserID: userID, TokenHash: hashToken(token)}); err != nil {
		return "", err
	}
	return token, nil
}

// newAdminSession is a session for the admin site only; the API doesn't accept it.
func (s *Server) newAdminSession(ctx context.Context, userID uuid.UUID) (string, error) {
	token := randomToken()
	s.deleteExpiredSessions(ctx, userID)
	if err := s.q.CreateAdminSession(ctx, dbgen.CreateAdminSessionParams{UserID: userID, TokenHash: hashToken(token)}); err != nil {
		return "", err
	}
	return token, nil
}

func (s *Server) deleteExpiredSessions(ctx context.Context, userID uuid.UUID) {
	if err := s.q.DeleteExpiredSessions(ctx, userID); err != nil {
		slog.Warn("delete expired sessions", "err", err)
	}
}

// randomToken is 256 random bits, URL-safe. crypto/rand.Read never fails (Go 1.24+).
func randomToken() string {
	raw := make([]byte, 32)
	_, _ = rand.Read(raw)
	return base64.RawURLEncoding.EncodeToString(raw)
}

func hashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

// ---- Google sign-in ----

// GoogleVerifier checks a Google ID token and returns the verified account.
type GoogleVerifier func(ctx context.Context, idToken string) (*Identity, error)

var errInvalidGoogleToken = errors.New("invalid Google token")

// NewGoogleVerifier accepts ID tokens issued by Google for one of `audiences`
// (the OAuth web client ID the app passes as webClientId).
func NewGoogleVerifier(audiences []string) GoogleVerifier {
	return func(ctx context.Context, raw string) (*Identity, error) {
		var payload *idtoken.Payload
		var err error
		for _, aud := range audiences {
			// idtoken skips the audience check for an empty audience, so never pass one.
			if aud == "" {
				continue
			}
			if payload, err = idtoken.Validate(ctx, raw, aud); err == nil {
				break
			}
		}
		if payload == nil {
			slog.Info("google token rejected", "err", err)
			return nil, errInvalidGoogleToken
		}
		// idtoken doesn't check the issuer.
		if payload.Issuer != "accounts.google.com" && payload.Issuer != "https://accounts.google.com" {
			return nil, errInvalidGoogleToken
		}
		email, _ := payload.Claims["email"].(string)
		verified, _ := payload.Claims["email_verified"].(bool)
		if payload.Subject == "" || email == "" || !verified {
			return nil, errInvalidGoogleToken
		}
		name, _ := payload.Claims["name"].(string)
		picture, _ := payload.Claims["picture"].(string)
		return &Identity{
			Provider: ProviderGoogle, Subject: payload.Subject,
			Email: strings.ToLower(email), Name: name, Picture: picture,
		}, nil
	}
}

// ---- Endpoints ----

type User struct {
	ID         uuid.UUID `json:"id"`
	Email      *string   `json:"email" doc:"Null for accounts made with Strava, which doesn't share emails"`
	Name       *string   `json:"name"`
	Username   *string   `json:"username" doc:"Cook name shown in the Tavern; null until chosen"`
	PictureURL *string   `json:"pictureUrl"`
	Goals      *Goals    `json:"goals" doc:"Daily goals; null until set, and the app uses its standard ones"`
}

func (s *Server) toUser(u dbgen.User) User {
	return User{ID: u.ID, Email: u.Email, Name: u.Name, Username: u.Username, PictureURL: u.PictureUrl, Goals: goalsOf(u)}
}

type SignInOutput struct {
	Body struct {
		Token string `json:"token" doc:"Session token: send as Authorization: Bearer <token>"`
		User  User   `json:"user"`
	}
}

type GoogleSignInInput struct {
	Body struct {
		IDToken string `json:"idToken" minLength:"1" doc:"ID token from Google Sign-In on the device"`
	}
}

type DevSignInInput struct {
	Body struct {
		Email string `json:"email" format:"email"`
	}
}

type MeOutput struct{ Body User }

func (s *Server) registerAuth(api huma.API) {
	tags := []string{"Auth"}
	public := []map[string][]string{} // no auth needed

	huma.Register(api, huma.Operation{
		OperationID: "signInWithGoogle", Method: http.MethodPost, Path: "/auth/google",
		Summary: "Sign in (or sign up) with a Google ID token", Tags: tags, Security: public,
	}, func(ctx context.Context, in *GoogleSignInInput) (*SignInOutput, error) {
		if s.verifyGoogle == nil {
			return nil, huma.Error503ServiceUnavailable("Google sign-in isn't configured on this server.")
		}
		id, err := s.verifyGoogle(ctx, in.Body.IDToken)
		if err != nil {
			return nil, huma.Error401Unauthorized("Google sign-in failed. Try again.")
		}
		user, err := s.resolveIdentity(ctx, *id, nil)
		if err != nil {
			return nil, err
		}
		return s.signedIn(ctx, user)
	})

	huma.Register(api, huma.Operation{
		OperationID: "signInDev", Method: http.MethodPost, Path: "/auth/dev",
		Summary: "Local development sign-in by email (disabled unless DEV_AUTH=1, never on Railway)",
		Tags:    tags, Security: public,
	}, func(ctx context.Context, in *DevSignInInput) (*SignInOutput, error) {
		if !s.devAuth {
			return nil, huma.Error404NotFound("Not found")
		}
		email := strings.ToLower(strings.TrimSpace(in.Body.Email))
		if _, err := mail.ParseAddress(email); err != nil {
			return nil, huma.Error422UnprocessableEntity("Enter a valid email.")
		}
		user, err := s.q.GetUserByEmail(ctx, email)
		if errors.Is(err, pgx.ErrNoRows) {
			user, err = s.q.CreateUser(ctx, dbgen.CreateUserParams{Email: &email})
		}
		if err != nil {
			return nil, err
		}
		return s.signedIn(ctx, user)
	})

	huma.Register(api, huma.Operation{
		OperationID: "signOut", Method: http.MethodPost, Path: "/auth/logout",
		Summary: "Sign out this device", Tags: tags, DefaultStatus: http.StatusNoContent,
	}, func(ctx context.Context, _ *struct{}) (*struct{}, error) {
		if id, ok := ctx.Value(sessionIDKey).(uuid.UUID); ok {
			if err := s.q.DeleteSession(ctx, id); err != nil {
				return nil, err
			}
		}
		return nil, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "getMe", Method: http.MethodGet, Path: "/me",
		Summary: "The signed-in user", Tags: tags,
	}, func(ctx context.Context, _ *struct{}) (*MeOutput, error) {
		u, err := s.q.GetUserByID(ctx, s.userID(ctx))
		if err != nil {
			return nil, err
		}
		// Accounts from before cook names existed get theirs here.
		if u, err = s.ensureUsername(ctx, u); err != nil {
			return nil, err
		}
		return &MeOutput{Body: s.toUser(u)}, nil
	})
}

func (s *Server) signedIn(ctx context.Context, user dbgen.User) (*SignInOutput, error) {
	user, err := s.ensureUsername(ctx, user)
	if err != nil {
		return nil, err
	}
	token, err := s.newSession(ctx, user.ID)
	if err != nil {
		return nil, err
	}
	out := &SignInOutput{}
	out.Body.Token = token
	out.Body.User = s.toUser(user)
	return out, nil
}
