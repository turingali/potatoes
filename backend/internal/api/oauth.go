package api

// Browser sign-in for Strava and Chess.com.
//
//  1. The app calls POST /auth/oauth/{provider}/start (or /me/identities/{provider}/start to
//     connect to the signed-in account) and keeps the returned flowSecret.
//  2. It opens authorizeUrl in a browser tab. The provider redirects to our callback, which
//     exchanges the code, resolves the user, and redirects to the app's returnUrl with a ticket.
//  3. The app sends ticket + flowSecret to POST /auth/oauth/finish and gets a session.
//
// The ticket travels through the browser; the secret never does. Finishing needs both, so a
// phished authorize link or an intercepted redirect alone can't produce a session.

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"html"
	"log/slog"
	"net/http"
	"net/url"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"potatoes/backend/internal/db/dbgen"
)

func (s *Server) redirectURI(provider string) string {
	return s.publicURL + "/auth/oauth/" + provider + "/callback"
}

// allowedReturnURL only lets the browser hand tickets back to the app itself.
func (s *Server) allowedReturnURL(raw string) bool {
	u, err := url.Parse(raw)
	if err != nil || u.Fragment != "" {
		return false
	}
	return u.Scheme == "potatoes" || (s.devAuth && u.Scheme == "exp")
}

type OAuthStartInput struct {
	Provider string `path:"provider" enum:"strava,chesscom"`
	Body     struct {
		ReturnURL string `json:"returnUrl" doc:"App deep link the browser returns to, e.g. potatoes://oauth-return"`
	}
}

type OAuthStartOutput struct {
	Body struct {
		AuthorizeURL string `json:"authorizeUrl" doc:"Open this in a browser tab"`
		FlowSecret   string `json:"flowSecret" doc:"Keep in the app; send to /auth/oauth/finish"`
	}
}

func (s *Server) startOAuth(ctx context.Context, in *OAuthStartInput, linkTo *uuid.UUID) (*OAuthStartOutput, error) {
	p, ok := s.oauth[in.Provider]
	if !ok {
		return nil, huma.Error503ServiceUnavailable(providerNames[in.Provider] + " sign-in isn't available yet.")
	}
	if !s.allowedReturnURL(in.Body.ReturnURL) {
		return nil, huma.Error422UnprocessableEntity("returnUrl must be an app link.")
	}
	if err := s.q.DeleteExpiredOAuthFlows(ctx); err != nil {
		slog.Warn("delete expired oauth flows", "err", err)
	}
	state, secret, verifier, nonce := randomToken(), randomToken(), randomToken(), randomToken()
	challenge := sha256.Sum256([]byte(verifier))
	link := pgUUID(linkTo)
	if err := s.q.CreateOAuthFlow(ctx, dbgen.CreateOAuthFlowParams{
		Provider: in.Provider, StateHash: hashToken(state), SecretHash: hashToken(secret),
		CodeVerifier: verifier, Nonce: nonce, ReturnUrl: in.Body.ReturnURL, LinkUserID: link,
	}); err != nil {
		return nil, err
	}
	out := &OAuthStartOutput{}
	out.Body.AuthorizeURL = p.AuthorizeURL(AuthorizeParams{
		RedirectURI: s.redirectURI(in.Provider), State: state, Nonce: nonce,
		CodeChallenge: base64.RawURLEncoding.EncodeToString(challenge[:]),
	})
	out.Body.FlowSecret = secret
	return out, nil
}

// oauthCallback is where the provider sends the browser. It always ends by redirecting to the
// app with ?ticket=… or ?error=…, except when the flow is unknown (then there's nowhere safe to go).
func (s *Server) oauthCallback(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	provider := r.PathValue("provider")
	p, ok := s.oauth[provider]
	if !ok {
		http.NotFound(w, r)
		return
	}
	query := r.URL.Query()
	flow, err := s.q.GetPendingOAuthFlow(ctx, dbgen.GetPendingOAuthFlowParams{
		StateHash: hashToken(query.Get("state")), Provider: provider,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		callbackPage(w, http.StatusBadRequest, "This sign-in link has expired. Go back to potatoes and try again.")
		return
	}
	if err != nil {
		slog.Error("oauth callback: load flow", "err", err)
		callbackPage(w, http.StatusInternalServerError, "Something went wrong. Go back to potatoes and try again.")
		return
	}

	back := func(key, value string) {
		u, _ := url.Parse(flow.ReturnUrl) // validated at start
		q := u.Query()
		q.Set(key, value)
		u.RawQuery = q.Encode()
		w.Header().Set("Cache-Control", "no-store")
		http.Redirect(w, r, u.String(), http.StatusFound)
	}
	ticket, problem := s.completeFlow(ctx, p, flow, query)
	if problem != "" {
		if err := s.q.DeleteOAuthFlow(ctx, flow.ID); err != nil {
			slog.Warn("oauth callback: delete flow", "err", err)
		}
		back("error", problem)
		return
	}
	back("ticket", ticket)
}

// completeFlow turns the provider's answer into a ticket for the app. If that isn't possible,
// problem says why, in words the app can show.
func (s *Server) completeFlow(ctx context.Context, p OAuthProvider, flow dbgen.OauthFlow, query url.Values) (ticket, problem string) {
	const somethingWrong = "Something went wrong. Try again."
	provider, name := flow.Provider, providerNames[flow.Provider]

	if e := query.Get("error"); e != "" {
		if e == "access_denied" {
			return "", "cancelled"
		}
		slog.Info("oauth callback: provider error", "provider", provider, "error", e)
		return "", name + " sign-in didn't complete. Try again."
	}
	code := query.Get("code")
	if code == "" {
		return "", name + " sign-in didn't complete. Try again."
	}

	exchangeCtx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	id, err := p.Exchange(exchangeCtx, ExchangeParams{
		RedirectURI: s.redirectURI(provider), Code: code, CodeVerifier: flow.CodeVerifier, Nonce: flow.Nonce,
	})
	if err != nil {
		slog.Warn("oauth callback: exchange", "provider", provider, "err", err)
		return "", fmt.Sprintf("Couldn't sign in with %s. Try again.", name)
	}

	var linkTo *uuid.UUID
	if flow.LinkUserID.Valid {
		u := uuid.UUID(flow.LinkUserID.Bytes)
		linkTo = &u
	}
	user, err := s.resolveIdentity(ctx, *id, linkTo)
	if err != nil {
		var se huma.StatusError
		if errors.As(err, &se) && se.GetStatus() < 500 {
			return "", se.Error()
		}
		slog.Error("oauth callback: resolve identity", "provider", provider, "err", err)
		return "", somethingWrong
	}

	ticket = randomToken()
	if err := s.q.CompleteOAuthFlow(ctx, dbgen.CompleteOAuthFlowParams{
		ID: flow.ID, TicketHash: hashToken(ticket), ResultUserID: pgUUID(&user.ID),
	}); err != nil {
		slog.Error("oauth callback: complete flow", "err", err)
		return "", somethingWrong
	}
	return ticket, ""
}

func callbackPage(w http.ResponseWriter, status int, msg string) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_, _ = fmt.Fprintf(w, `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">`+
		`<title>potatoes</title><body style="font-family:system-ui,sans-serif;padding:32px;color:#1D1C1A;background:#F6F5F2">`+
		`<p style="font-size:18px">%s</p></body>`, html.EscapeString(msg))
}

type OAuthFinishInput struct {
	Body struct {
		Ticket     string `json:"ticket" minLength:"1"`
		FlowSecret string `json:"flowSecret" minLength:"1"`
	}
}

type OAuthFinishOutput struct {
	Body struct {
		Token *string `json:"token,omitempty" doc:"New session token; absent when this connected a provider to an already signed-in account"`
		User  User    `json:"user"`
	}
}

func (s *Server) finishOAuth(ctx context.Context, in *OAuthFinishInput) (*OAuthFinishOutput, error) {
	row, err := s.q.TakeOAuthFlow(ctx, dbgen.TakeOAuthFlowParams{
		TicketHash: hashToken(in.Body.Ticket), SecretHash: hashToken(in.Body.FlowSecret),
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, huma.Error401Unauthorized("This sign-in has expired. Try again.")
	}
	if err != nil {
		return nil, err
	}
	user, err := s.q.GetUserByID(ctx, uuid.UUID(row.ResultUserID.Bytes))
	if err != nil {
		return nil, err
	}
	if user, err = s.ensureUsername(ctx, user); err != nil {
		return nil, err
	}
	out := &OAuthFinishOutput{}
	out.Body.User = s.toUser(user)
	if !row.LinkUserID.Valid {
		token, err := s.newSession(ctx, user.ID)
		if err != nil {
			return nil, err
		}
		out.Body.Token = &token
	}
	return out, nil
}

// ---- Endpoints ----

type ProvidersOutput struct {
	Body struct {
		Google   bool `json:"google"`
		Strava   bool `json:"strava"`
		ChessCom bool `json:"chesscom"`
	}
}

type ConnectedIdentity struct {
	Provider    string    `json:"provider" enum:"google,strava,chesscom"`
	ConnectedAt time.Time `json:"connectedAt"`
}

type IdentitiesOutput struct {
	Body struct {
		Identities []ConnectedIdentity `json:"identities"`
	}
}

type ProviderPath struct {
	Provider string `path:"provider" enum:"google,strava,chesscom"`
}

func (s *Server) registerOAuth(api huma.API) {
	tags := []string{"Auth"}
	public := []map[string][]string{}

	huma.Register(api, huma.Operation{
		OperationID: "getAuthProviders", Method: http.MethodGet, Path: "/auth/providers",
		Summary: "Which sign-in providers this server has set up", Tags: tags, Security: public,
	}, func(ctx context.Context, _ *struct{}) (*ProvidersOutput, error) {
		out := &ProvidersOutput{}
		out.Body.Google = s.verifyGoogle != nil
		_, out.Body.Strava = s.oauth[ProviderStrava]
		_, out.Body.ChessCom = s.oauth[ProviderChessCom]
		return out, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "startOAuthSignIn", Method: http.MethodPost, Path: "/auth/oauth/{provider}/start",
		Summary: "Start signing in (or up) with Strava or Chess.com in a browser", Tags: tags, Security: public,
	}, func(ctx context.Context, in *OAuthStartInput) (*OAuthStartOutput, error) {
		return s.startOAuth(ctx, in, nil)
	})

	huma.Register(api, huma.Operation{
		OperationID: "startConnectIdentity", Method: http.MethodPost, Path: "/me/identities/{provider}/start",
		Summary: "Start connecting Strava or Chess.com to the signed-in account", Tags: tags,
	}, func(ctx context.Context, in *OAuthStartInput) (*OAuthStartOutput, error) {
		id := s.userID(ctx)
		return s.startOAuth(ctx, in, &id)
	})

	huma.Register(api, huma.Operation{
		OperationID: "finishOAuth", Method: http.MethodPost, Path: "/auth/oauth/finish",
		Summary: "Finish a browser sign-in or connection with the ticket from the redirect",
		Tags:    tags, Security: public,
	}, s.finishOAuth)

	huma.Register(api, huma.Operation{
		OperationID: "listIdentities", Method: http.MethodGet, Path: "/me/identities",
		Summary: "Sign-in methods connected to this account", Tags: tags,
	}, func(ctx context.Context, _ *struct{}) (*IdentitiesOutput, error) {
		rows, err := s.q.ListIdentities(ctx, s.userID(ctx))
		if err != nil {
			return nil, err
		}
		out := &IdentitiesOutput{}
		out.Body.Identities = make([]ConnectedIdentity, len(rows))
		for i, r := range rows {
			out.Body.Identities[i] = ConnectedIdentity{Provider: r.Provider, ConnectedAt: r.CreatedAt}
		}
		return out, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "disconnectIdentity", Method: http.MethodDelete, Path: "/me/identities/{provider}",
		Summary: "Disconnect a sign-in method (not the last one)", Tags: tags, DefaultStatus: http.StatusNoContent,
	}, func(ctx context.Context, in *ProviderPath) (*struct{}, error) {
		userID := s.userID(ctx)
		has, err := s.q.HasIdentity(ctx, dbgen.HasIdentityParams{UserID: userID, Provider: in.Provider})
		if err != nil {
			return nil, err
		}
		if !has {
			return nil, huma.Error404NotFound(providerNames[in.Provider] + " isn't connected.")
		}
		n, err := s.q.DeleteIdentity(ctx, dbgen.DeleteIdentityParams{UserID: userID, Provider: in.Provider})
		if err != nil {
			return nil, err
		}
		if n == 0 {
			return nil, huma.Error409Conflict("This is your only way to sign in, so it can't be disconnected.")
		}
		return nil, nil
	})
}

func pgUUID(id *uuid.UUID) pgtype.UUID {
	if id == nil {
		return pgtype.UUID{}
	}
	return pgtype.UUID{Bytes: *id, Valid: true}
}
