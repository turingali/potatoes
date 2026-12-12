package api

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"
)

// OAuthProvider is a sign-in provider used through the browser (authorization code flow).
// The code is exchanged on the server, so client secrets never ship in the app.
type OAuthProvider interface {
	AuthorizeURL(p AuthorizeParams) string
	Exchange(ctx context.Context, p ExchangeParams) (*Identity, error)
}

type AuthorizeParams struct {
	RedirectURI, State, Nonce, CodeChallenge string
}

type ExchangeParams struct {
	RedirectURI, Code, CodeVerifier, Nonce string
}

var oauthHTTP = &http.Client{Timeout: 15 * time.Second}

func postForm(ctx context.Context, endpoint string, form url.Values, out any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Accept", "application/json")
	res, err := oauthHTTP.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	body, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return err
	}
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("token endpoint %s: %d %s", endpoint, res.StatusCode, truncate(string(body), 300))
	}
	return json.Unmarshal(body, out)
}

func truncate(s string, n int) string {
	if len(s) > n {
		return s[:n]
	}
	return s
}

// ---- Strava ----
// https://developers.strava.com/docs/authentication/ — no PKCE, no email; the secret is required.

type Strava struct{ ClientID, ClientSecret string }

func (p Strava) AuthorizeURL(a AuthorizeParams) string {
	q := url.Values{
		"client_id":       {p.ClientID},
		"redirect_uri":    {a.RedirectURI},
		"response_type":   {"code"},
		"approval_prompt": {"auto"},
		"scope":           {"read"},
		"state":           {a.State},
	}
	return "https://www.strava.com/oauth/authorize?" + q.Encode()
}

func (p Strava) Exchange(ctx context.Context, e ExchangeParams) (*Identity, error) {
	var res struct {
		Athlete struct {
			ID        int64  `json:"id"`
			FirstName string `json:"firstname"`
			LastName  string `json:"lastname"`
			Profile   string `json:"profile"`
		} `json:"athlete"`
	}
	err := postForm(ctx, "https://www.strava.com/oauth/token", url.Values{
		"client_id":     {p.ClientID},
		"client_secret": {p.ClientSecret},
		"code":          {e.Code},
		"grant_type":    {"authorization_code"},
	}, &res)
	if err != nil {
		return nil, err
	}
	a := res.Athlete
	if a.ID == 0 {
		return nil, errors.New("strava: no athlete in token response")
	}
	// We only need who they are; the access token is dropped, never stored.
	id := &Identity{
		Provider: ProviderStrava,
		Subject:  strconv.FormatInt(a.ID, 10),
		Name:     strings.TrimSpace(a.FirstName + " " + a.LastName),
	}
	// Without a photo Strava sends a relative placeholder path; keep only real URLs.
	if strings.HasPrefix(a.Profile, "https://") {
		id.Picture = a.Profile
	}
	return id, nil
}

// ---- Chess.com ----
// OpenID Connect: https://oauth.chess.com/.well-known/openid-configuration (PKCE S256).

const chessComIssuer = "https://oauth.chess.com"

type ChessCom struct{ ClientID, ClientSecret string }

func (p ChessCom) AuthorizeURL(a AuthorizeParams) string {
	q := url.Values{
		"client_id":             {p.ClientID},
		"redirect_uri":          {a.RedirectURI},
		"response_type":         {"code"},
		"scope":                 {"openid profile email"},
		"state":                 {a.State},
		"nonce":                 {a.Nonce},
		"code_challenge":        {a.CodeChallenge},
		"code_challenge_method": {"S256"},
	}
	return chessComIssuer + "/authorize?" + q.Encode()
}

func (p ChessCom) Exchange(ctx context.Context, e ExchangeParams) (*Identity, error) {
	form := url.Values{
		"grant_type":    {"authorization_code"},
		"code":          {e.Code},
		"redirect_uri":  {e.RedirectURI},
		"client_id":     {p.ClientID},
		"code_verifier": {e.CodeVerifier},
	}
	if p.ClientSecret != "" {
		form.Set("client_secret", p.ClientSecret)
	}
	var res struct {
		IDToken string `json:"id_token"`
	}
	if err := postForm(ctx, chessComIssuer+"/token", form, &res); err != nil {
		return nil, err
	}
	claims, err := p.checkIDToken(res.IDToken, e.Nonce)
	if err != nil {
		return nil, err
	}
	id := &Identity{Provider: ProviderChessCom, Subject: claims.Subject, Name: claims.Username, Picture: claims.Picture}
	if claims.EmailVerified {
		id.Email = strings.ToLower(claims.Email)
	}
	return id, nil
}

type chessComClaims struct {
	Issuer        string   `json:"iss"`
	Audience      audience `json:"aud"`
	Subject       string   `json:"sub"`
	Expiry        int64    `json:"exp"`
	Nonce         string   `json:"nonce"`
	Username      string   `json:"preferred_username"`
	Picture       string   `json:"picture"`
	Email         string   `json:"email"`
	EmailVerified bool     `json:"email_verified"`
}

// checkIDToken validates the claims of an ID token we received straight from Chess.com's token
// endpoint over TLS. OpenID Connect Core §3.1.3.7 allows skipping the signature check in that
// case; issuer, audience, expiry and our nonce are still checked.
func (p ChessCom) checkIDToken(raw, nonce string) (*chessComClaims, error) {
	parts := strings.Split(raw, ".")
	if len(parts) != 3 {
		return nil, errors.New("chess.com: malformed id_token")
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil, fmt.Errorf("chess.com: id_token payload: %w", err)
	}
	var c chessComClaims
	if err := json.Unmarshal(payload, &c); err != nil {
		return nil, fmt.Errorf("chess.com: id_token claims: %w", err)
	}
	switch {
	case c.Issuer != chessComIssuer:
		return nil, fmt.Errorf("chess.com: issuer %q", c.Issuer)
	case !slices.Contains(c.Audience, p.ClientID):
		return nil, errors.New("chess.com: id_token is for another client")
	case time.Now().Unix() > c.Expiry:
		return nil, errors.New("chess.com: id_token expired")
	case c.Nonce != nonce:
		return nil, errors.New("chess.com: nonce mismatch")
	case c.Subject == "":
		return nil, errors.New("chess.com: no subject")
	}
	return &c, nil
}

// audience is the JWT "aud" claim: a string or an array of strings.
type audience []string

func (a *audience) UnmarshalJSON(b []byte) error {
	var one string
	if err := json.Unmarshal(b, &one); err == nil {
		*a = []string{one}
		return nil
	}
	var many []string
	if err := json.Unmarshal(b, &many); err != nil {
		return err
	}
	*a = many
	return nil
}
