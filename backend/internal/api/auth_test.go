package api_test

// Integration tests for sign-in, sessions and per-user data isolation.
// They need an empty Postgres: TEST_DATABASE_URL=postgres://... go test ./internal/api/
// Google is faked: an ID token "google:<sub>:<email>" verifies as that identity.

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"potatoes/backend/internal/api"
	"potatoes/backend/internal/db"
)

func fakeGoogle(_ context.Context, tok string) (*api.Identity, error) {
	parts := strings.Split(tok, ":")
	if len(parts) != 3 || parts[0] != "google" {
		return nil, errors.New("bad token")
	}
	return &api.Identity{Provider: api.ProviderGoogle, Subject: parts[1], Email: parts[2], Name: "Test " + parts[1], Picture: "https://example.com/" + parts[1] + ".png"}, nil
}

type client struct {
	t     *testing.T
	srv   *httptest.Server
	token string
}

func (c *client) do(method, path string, body any) (int, map[string]any) {
	c.t.Helper()
	var buf bytes.Buffer
	if body != nil {
		_ = json.NewEncoder(&buf).Encode(body)
	}
	req, _ := http.NewRequest(method, c.srv.URL+path, &buf)
	req.Header.Set("Content-Type", "application/json")
	if c.token != "" {
		req.Header.Set("Authorization", "Bearer "+c.token)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		c.t.Fatal(err)
	}
	defer res.Body.Close()
	var out map[string]any
	_ = json.NewDecoder(res.Body).Decode(&out)
	return res.StatusCode, out
}

func (c *client) signIn(idToken string) map[string]any {
	c.t.Helper()
	status, out := c.do("POST", "/auth/google", map[string]string{"idToken": idToken})
	if status != 200 {
		c.t.Fatalf("sign in %q: status %d %v", idToken, status, out)
	}
	c.token = out["token"].(string)
	return out["user"].(map[string]any)
}

func setup(t *testing.T, devAuth bool) *httptest.Server {
	return setupWith(t, api.Options{VerifyGoogle: fakeGoogle, DevAuth: devAuth})
}

func setupWith(t *testing.T, opts api.Options) *httptest.Server {
	srv, _ := setupServer(t, opts)
	return srv
}

// setupServer also returns the *api.Server, for tests that drive background work directly.
func setupServer(t *testing.T, opts api.Options) (*httptest.Server, *api.Server) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := db.Connect(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := db.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, "TRUNCATE users CASCADE"); err != nil {
		t.Fatal(err)
	}
	server := api.NewServer(pool, opts)
	srv := httptest.NewServer(server.Handler())
	t.Cleanup(srv.Close)
	return srv, server
}

// testDB changes the test database directly, for things that take time to happen.
func testDB(t *testing.T, sql string) {
	t.Helper()
	pool, err := db.Connect(context.Background(), os.Getenv("TEST_DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if _, err := pool.Exec(context.Background(), sql); err != nil {
		t.Fatal(err)
	}
}

const day = "from=2026-01-01T00:00:00Z&to=2026-01-02T00:00:00Z"

func meal(name string) map[string]any {
	return map[string]any{
		"name": name, "mealType": "lunch", "eatenAt": "2026-01-01T12:00:00Z",
		"items": []map[string]any{{"name": name, "amount": 100, "unit": "g", "proteinG": 10}},
	}
}

func TestHomeAndDocs(t *testing.T) {
	c := &client{t: t, srv: setupWith(t, api.Options{HideDocs: true})}
	for _, p := range []string{"/docs", "/openapi.json", "/openapi.yaml", "/openapi-3.1.json", "/schemas/HealthOutputBody.json"} {
		res, err := http.Get(c.srv.URL + p)
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		if res.StatusCode != 404 {
			t.Errorf("%s on the live server: %d, want 404", p, res.StatusCode)
		}
	}
	res, err := http.Get(c.srv.URL + "/")
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	page, _ := io.ReadAll(res.Body)
	if res.StatusCode != 200 || res.Request.URL.Path != "/" || !strings.Contains(string(page), "<h1>Potatoes</h1>") {
		t.Errorf("home: %d at %s", res.StatusCode, res.Request.URL.Path)
	}
}

func TestAuth(t *testing.T) {
	srv := setup(t, false)
	anon := &client{t: t, srv: srv}

	t.Run("data needs a session; health and docs don't", func(t *testing.T) {
		for _, p := range []string{"/meals?" + day, "/supplements", "/me"} {
			if s, _ := anon.do("GET", p, nil); s != 401 {
				t.Errorf("%s without token: %d, want 401", p, s)
			}
		}
		for _, p := range []string{"/health", "/docs", "/openapi.json"} {
			if s, _ := anon.do("GET", p, nil); s != 200 {
				t.Errorf("%s: %d, want 200", p, s)
			}
		}
		anon.token = "not-a-real-session"
		if s, _ := anon.do("GET", "/me", nil); s != 401 {
			t.Errorf("bogus token: %d, want 401", s)
		}
		anon.token = ""
	})

	t.Run("bad Google token is rejected", func(t *testing.T) {
		if s, _ := anon.do("POST", "/auth/google", map[string]string{"idToken": "forged"}); s != 401 {
			t.Errorf("status %d, want 401", s)
		}
	})

	alice := &client{t: t, srv: srv}
	bob := &client{t: t, srv: srv}
	var aliceID any

	t.Run("first Google sign-in creates the user; again finds the same one", func(t *testing.T) {
		u := alice.signIn("google:alice-sub:alice@example.com")
		aliceID = u["id"]
		if u["email"] != "alice@example.com" || u["name"] != "Test alice-sub" {
			t.Errorf("user = %v", u)
		}
		again := &client{t: t, srv: srv}
		if again.signIn("google:alice-sub:alice@example.com")["id"] != aliceID {
			t.Error("second sign-in made a new user")
		}
		if s, me := alice.do("GET", "/me", nil); s != 200 || me["id"] != aliceID {
			t.Errorf("/me = %d %v", s, me)
		}
	})

	t.Run("users only see their own data", func(t *testing.T) {
		bob.signIn("google:bob-sub:bob@example.com")
		s, m := alice.do("POST", "/meals", meal("Alice oats"))
		if s != 201 && s != 200 {
			t.Fatalf("create meal: %d %v", s, m)
		}
		aliceMeal := m["id"].(string)

		if _, out := bob.do("GET", "/meals?"+day, nil); len(out["meals"].([]any)) != 0 {
			t.Errorf("bob sees alice's meals: %v", out["meals"])
		}
		if s, _ := bob.do("GET", "/meals/"+aliceMeal, nil); s != 404 {
			t.Errorf("bob GET alice's meal: %d, want 404", s)
		}
		if s, _ := bob.do("DELETE", "/meals/"+aliceMeal, nil); s != 404 {
			t.Errorf("bob DELETE alice's meal: %d, want 404", s)
		}
		if s, _ := bob.do("PUT", "/meals/"+aliceMeal, meal("hacked")); s != 404 {
			t.Errorf("bob PUT alice's meal: %d, want 404", s)
		}
		if _, out := alice.do("GET", "/meals?"+day, nil); len(out["meals"].([]any)) != 1 {
			t.Errorf("alice should still have her meal: %v", out)
		}
	})

	t.Run("signing out ends only that session", func(t *testing.T) {
		other := &client{t: t, srv: srv}
		other.signIn("google:alice-sub:alice@example.com")
		if s, _ := alice.do("POST", "/auth/logout", nil); s != 204 {
			t.Errorf("logout: %d", s)
		}
		if s, _ := alice.do("GET", "/me", nil); s != 401 {
			t.Errorf("after logout: %d, want 401", s)
		}
		if s, _ := other.do("GET", "/me", nil); s != 200 {
			t.Errorf("other device signed out too: %d", s)
		}
	})

	t.Run("dev sign-in is off by default", func(t *testing.T) {
		if s, _ := anon.do("POST", "/auth/dev", map[string]string{"email": "x@example.com"}); s != 404 {
			t.Errorf("status %d, want 404", s)
		}
	})
}

func TestClaimExistingDataByEmail(t *testing.T) {
	srv := setup(t, true)

	// Data created before Google sign-in existed (the old single owner, via dev sign-in).
	old := &client{t: t, srv: srv}
	_, out := old.do("POST", "/auth/dev", map[string]string{"email": "Me@Example.com"})
	old.token = out["token"].(string)
	ownerID := out["user"].(map[string]any)["id"]
	old.do("POST", "/meals", meal("Old meal"))

	g := &client{t: t, srv: srv}
	u := g.signIn("google:me-sub:me@example.com")
	if u["id"] != ownerID {
		t.Fatalf("Google sign-in didn't claim the existing account: %v vs %v", u["id"], ownerID)
	}
	if _, out := g.do("GET", "/meals?"+day, nil); len(out["meals"].([]any)) != 1 {
		t.Errorf("claimed account should have the old meal: %v", out)
	}

	// A different Google account with the same email can't take it over.
	if s, _ := (&client{t: t, srv: srv}).do("POST", "/auth/google",
		map[string]string{"idToken": "google:someone-else:me@example.com"}); s != 409 {
		t.Errorf("takeover attempt: %d, want 409", s)
	}
	fmt.Fprintln(os.Stderr, "claim ok")
}
