package api_test

// Browser sign-in (Strava, Chess.com) with a fake provider: the "code" the provider returns is
// "<sub>" or "<sub>:<verified email>".

import (
	"context"
	"net/http"
	"net/url"
	"strings"
	"testing"

	"potatoes/backend/internal/api"
)

type fakeProvider struct{ name string }

func (f fakeProvider) AuthorizeURL(p api.AuthorizeParams) string {
	return "https://provider.example/authorize?" + url.Values{"state": {p.State}, "redirect_uri": {p.RedirectURI}}.Encode()
}

func (f fakeProvider) Exchange(_ context.Context, p api.ExchangeParams) (*api.Identity, error) {
	sub, email, _ := strings.Cut(p.Code, ":")
	return &api.Identity{Provider: f.name, Subject: sub, Email: email, Name: f.name + " " + sub}, nil
}

var noRedirects = &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

// browse runs one browser round trip: start (optionally as a signed-in user), the provider
// redirect with `code` (or `providerError`), and returns the app redirect's query plus the secret.
func browse(t *testing.T, c *client, startPath, code, providerError string) (url.Values, string) {
	t.Helper()
	status, out := c.do("POST", startPath, map[string]string{"returnUrl": "potatoes://oauth-return"})
	if status != 200 {
		t.Fatalf("start %s: %d %v", startPath, status, out)
	}
	authorize, _ := url.Parse(out["authorizeUrl"].(string))
	redirect, _ := url.Parse(authorize.Query().Get("redirect_uri"))
	if !strings.HasPrefix(redirect.String(), "https://api.example/auth/oauth/") {
		t.Fatalf("redirect_uri = %s", redirect)
	}
	q := url.Values{"state": {authorize.Query().Get("state")}}
	if providerError != "" {
		q.Set("error", providerError)
	} else {
		q.Set("code", code)
	}
	res, err := noRedirects.Get(c.srv.URL + redirect.Path + "?" + q.Encode())
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusFound {
		t.Fatalf("callback status %d", res.StatusCode)
	}
	back, _ := url.Parse(res.Header.Get("Location"))
	if back.Scheme != "potatoes" {
		t.Fatalf("callback redirected to %s", back)
	}
	return back.Query(), out["flowSecret"].(string)
}

func TestOAuthSignIn(t *testing.T) {
	srv := setupWith(t, api.Options{
		VerifyGoogle: fakeGoogle,
		OAuth: map[string]api.OAuthProvider{
			api.ProviderStrava:   fakeProvider{api.ProviderStrava},
			api.ProviderChessCom: fakeProvider{api.ProviderChessCom},
		},
		PublicURL: "https://api.example",
	})
	anon := &client{t: t, srv: srv}

	t.Run("providers endpoint", func(t *testing.T) {
		_, out := anon.do("GET", "/auth/providers", nil)
		if out["google"] != true || out["strava"] != true || out["chesscom"] != true {
			t.Errorf("providers = %v", out)
		}
	})

	t.Run("return URL must be the app", func(t *testing.T) {
		for _, u := range []string{"https://evil.example/steal", "exp://192.168.1.2:8081/--/oauth-return", "potatoes://x#frag"} {
			if s, _ := anon.do("POST", "/auth/oauth/strava/start", map[string]string{"returnUrl": u}); s != 422 {
				t.Errorf("%s: %d, want 422", u, s)
			}
		}
	})

	var stravaUser any
	t.Run("Strava sign-in creates an account without email, once", func(t *testing.T) {
		q, secret := browse(t, anon, "/auth/oauth/strava/start", "athlete-1", "")
		ticket := q.Get("ticket")
		if ticket == "" {
			t.Fatalf("no ticket: %v", q)
		}
		if s, _ := anon.do("POST", "/auth/oauth/finish", map[string]string{"ticket": ticket, "flowSecret": "wrong"}); s != 401 {
			t.Errorf("wrong secret: %d, want 401", s)
		}
		s, out := anon.do("POST", "/auth/oauth/finish", map[string]string{"ticket": ticket, "flowSecret": secret})
		if s != 200 || out["token"] == nil {
			t.Fatalf("finish: %d %v", s, out)
		}
		user := out["user"].(map[string]any)
		if user["email"] != nil || user["name"] != "strava athlete-1" {
			t.Errorf("user = %v", user)
		}
		stravaUser = user["id"]
		if s, _ := anon.do("POST", "/auth/oauth/finish", map[string]string{"ticket": ticket, "flowSecret": secret}); s != 401 {
			t.Errorf("reused ticket: %d, want 401", s)
		}
		me := &client{t: t, srv: srv, token: out["token"].(string)}
		if s, m := me.do("GET", "/me", nil); s != 200 || m["id"] != stravaUser {
			t.Errorf("/me = %d %v", s, m)
		}

		q, secret = browse(t, anon, "/auth/oauth/strava/start", "athlete-1", "")
		_, out = anon.do("POST", "/auth/oauth/finish", map[string]string{"ticket": q.Get("ticket"), "flowSecret": secret})
		if out["user"].(map[string]any)["id"] != stravaUser {
			t.Error("second Strava sign-in made a new user")
		}
	})

	t.Run("cancel and stale links", func(t *testing.T) {
		q, _ := browse(t, anon, "/auth/oauth/strava/start", "", "access_denied")
		if q.Get("error") != "cancelled" || q.Get("ticket") != "" {
			t.Errorf("cancel redirect = %v", q)
		}
		res, err := noRedirects.Get(srv.URL + "/auth/oauth/strava/callback?state=made-up&code=athlete-1")
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		if res.StatusCode != 400 {
			t.Errorf("unknown state: %d, want 400", res.StatusCode)
		}
	})

	alice := &client{t: t, srv: srv}
	aliceID := alice.signIn("google:alice-sub:alice@example.com")["id"]

	t.Run("Chess.com with the same verified email joins the Google account", func(t *testing.T) {
		q, secret := browse(t, anon, "/auth/oauth/chesscom/start", "magnus:alice@example.com", "")
		_, out := anon.do("POST", "/auth/oauth/finish", map[string]string{"ticket": q.Get("ticket"), "flowSecret": secret})
		if out["user"].(map[string]any)["id"] != aliceID {
			t.Errorf("chess.com sign-in went to %v, want alice %v", out["user"], aliceID)
		}
	})

	t.Run("connect Strava to the signed-in account", func(t *testing.T) {
		q, secret := browse(t, alice, "/me/identities/strava/start", "athlete-2", "")
		_, out := anon.do("POST", "/auth/oauth/finish", map[string]string{"ticket": q.Get("ticket"), "flowSecret": secret})
		if out["token"] != nil || out["user"].(map[string]any)["id"] != aliceID {
			t.Errorf("connect finish = %v", out)
		}
		q, secret = browse(t, anon, "/auth/oauth/strava/start", "athlete-2", "")
		_, out = anon.do("POST", "/auth/oauth/finish", map[string]string{"ticket": q.Get("ticket"), "flowSecret": secret})
		if out["user"].(map[string]any)["id"] != aliceID {
			t.Error("Strava sign-in after connecting didn't open alice's account")
		}
		_, ids := alice.do("GET", "/me/identities", nil)
		if n := len(ids["identities"].([]any)); n != 3 {
			t.Errorf("identities = %v, want google+chesscom+strava", ids)
		}
	})

	t.Run("can't connect a Strava account that belongs to someone else", func(t *testing.T) {
		bob := &client{t: t, srv: srv}
		bob.signIn("google:bob-sub:bob@example.com")
		q, _ := browse(t, bob, "/me/identities/strava/start", "athlete-1", "")
		if !strings.Contains(q.Get("error"), "different potatoes account") || q.Get("ticket") != "" {
			t.Errorf("redirect = %v", q)
		}
	})

	t.Run("disconnect, but never the last sign-in method", func(t *testing.T) {
		if s, _ := alice.do("DELETE", "/me/identities/strava", nil); s != 204 {
			t.Errorf("disconnect strava: %d", s)
		}
		if s, _ := alice.do("DELETE", "/me/identities/strava", nil); s != 404 {
			t.Errorf("disconnect again: %d, want 404", s)
		}
		if s, _ := alice.do("DELETE", "/me/identities/chesscom", nil); s != 204 {
			t.Errorf("disconnect chess.com: %d", s)
		}
		if s, _ := alice.do("DELETE", "/me/identities/google", nil); s != 409 {
			t.Errorf("disconnect last: %d, want 409", s)
		}
	})
}
