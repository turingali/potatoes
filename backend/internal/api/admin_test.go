package api_test

import (
	"io"
	"net/http"
	"net/http/cookiejar"
	"strings"
	"testing"

	"potatoes/backend/internal/api"
)

func TestAdminSite(t *testing.T) {
	srv := setupWith(t, api.Options{
		VerifyGoogle: fakeGoogle, AdminEmails: []string{" Admin@Example.com "}, GoogleWebClientID: "web-client",
	})
	jar, _ := cookiejar.New(nil)
	browser := &http.Client{Jar: jar}
	get := func() (int, string) {
		t.Helper()
		res, err := browser.Get(srv.URL + "/admin")
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		b, _ := io.ReadAll(res.Body)
		return res.StatusCode, string(b)
	}
	login := func(credential, origin string) int {
		t.Helper()
		req, _ := http.NewRequest("POST", srv.URL+"/admin/login", strings.NewReader(`{"credential":"`+credential+`"}`))
		req.Header.Set("Content-Type", "application/json")
		if origin != "" {
			req.Header.Set("Origin", origin)
		}
		res, err := browser.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		return res.StatusCode
	}

	// Some app activity to count.
	bob := &client{t: t, srv: srv}
	bob.signIn("google:bob-sub:bob@example.com")
	bob.do("POST", "/meals", meal("Bob oats"))

	if s, body := get(); s != 200 || !strings.Contains(body, `data-client_id="web-client"`) || strings.Contains(body, "App stats") {
		t.Fatalf("signed out: %d, want the sign-in page", s)
	}
	if s := login("google:bob-sub:bob@example.com", ""); s != 403 {
		t.Errorf("non-admin login: %d, want 403", s)
	}
	if s := login("google:admin-sub:admin@example.com", "https://evil.example"); s != 403 {
		t.Errorf("cross-site login: %d, want 403", s)
	}
	if s := login("forged", ""); s != 401 {
		t.Errorf("forged token: %d, want 401", s)
	}
	if s := login("google:admin-sub:admin@example.com", ""); s != 204 {
		t.Fatalf("admin login: %d, want 204", s)
	}

	s, body := get()
	if s != 200 || !strings.Contains(body, "App stats") {
		t.Fatalf("signed in: %d %s", s, body)
	}
	for _, want := range []string{
		`<div class="value">2</div><div class="label">Users</div>`,
		`<div class="value">1</div><div class="label">Meals logged</div>`,
		`<div class="value">1</div><div class="label">Active today</div>`, // the admin site doesn't count as app use,
		"Show as table",
	} {
		if !strings.Contains(body, want) {
			t.Errorf("stats page is missing %q", want)
		}
	}

	// The app API is unaffected, and the old JSON endpoint is gone.
	if s, _ := bob.do("GET", "/admin/stats", nil); s != 404 && s != 405 {
		t.Errorf("/admin/stats: %d, want 404", s)
	}

	req, _ := http.NewRequest("POST", srv.URL+"/admin/logout", nil)
	res, err := browser.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if _, body := get(); strings.Contains(body, "App stats") {
		t.Error("still signed in after signing out")
	}
}
