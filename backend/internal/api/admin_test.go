package api_test

import (
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"strings"
	"testing"

	"golang.org/x/crypto/bcrypt"

	"potatoes/backend/internal/api"
)

func TestAdminSite(t *testing.T) {
	hash, _ := bcrypt.GenerateFromPassword([]byte("correct horse battery"), bcrypt.MinCost)
	srv := setupWith(t, api.Options{
		VerifyGoogle: fakeGoogle, AdminEmails: []string{" Admin@Example.com "}, AdminPasswordHash: string(hash),
	})
	jar, _ := cookiejar.New(nil)
	// Don't follow redirects, so each response's status is visible.
	browser := &http.Client{Jar: jar, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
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
	var fetchSite string // Sec-Fetch-Site to send, if any
	login := func(email, password, origin, ip string) (int, string) {
		t.Helper()
		form := url.Values{"email": {email}, "password": {password}}
		req, _ := http.NewRequest("POST", srv.URL+"/admin/login", strings.NewReader(form.Encode()))
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		if origin != "" {
			req.Header.Set("Origin", origin)
		}
		if ip != "" {
			req.Header.Set("X-Forwarded-For", ip)
		}
		if fetchSite != "" {
			req.Header.Set("Sec-Fetch-Site", fetchSite)
		}
		res, err := browser.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		b, _ := io.ReadAll(res.Body)
		return res.StatusCode, string(b)
	}

	// Some app activity to count.
	bob := &client{t: t, srv: srv}
	bob.signIn("google:bob-sub:bob@example.com")
	bob.do("POST", "/meals", meal("Bob oats"))

	if s, body := get(); s != 200 || !strings.Contains(body, `name="password"`) || strings.Contains(body, "App stats") {
		t.Fatalf("signed out: %d, want the sign-in form", s)
	}
	if s, body := login("admin@example.com", "wrong", "", "203.0.113.1"); s != 401 || !strings.Contains(body, "don’t match") {
		t.Errorf("wrong password: %d", s)
	}
	if s, _ := login("bob@example.com", "correct horse battery", "", "203.0.113.1"); s != 401 {
		t.Errorf("non-admin email with the right password: %d, want 401", s)
	}
	if s, _ := login("admin@example.com", "correct horse battery", "https://evil.example", "203.0.113.1"); s != 403 {
		t.Errorf("cross-site login: %d, want 403", s)
	}

	t.Run("browsers: Sec-Fetch-Site decides, Origin null is fine from the same site", func(t *testing.T) {
		fetchSite = "cross-site"
		if s, _ := login("admin@example.com", "correct horse battery", "", "203.0.113.5"); s != 403 {
			t.Errorf("Sec-Fetch-Site cross-site: %d, want 403", s)
		}
		// Chrome sends Origin: null for forms on no-referrer pages; this is what broke sign-in.
		fetchSite = "same-origin"
		if s, _ := login("admin@example.com", "wrong", "null", "203.0.113.5"); s != 401 {
			t.Errorf("same-origin form with Origin null: %d, want 401 (checked, not refused)", s)
		}
		fetchSite = ""
		if s, _ := login("admin@example.com", "wrong", "null", "203.0.113.5"); s != 403 {
			t.Errorf("Origin null without Sec-Fetch-Site: %d, want 403", s)
		}
		if s, _ := login("admin@example.com", "wrong", srv.URL, "203.0.113.5"); s != 401 {
			t.Errorf("matching Origin: %d, want 401 (checked, not refused)", s)
		}
	})

	t.Run("an address is locked out after 5 failures", func(t *testing.T) {
		for i := 0; i < 5; i++ {
			login("admin@example.com", "guess", "", "198.51.100.7")
		}
		if s, _ := login("admin@example.com", "correct horse battery", "", "198.51.100.7"); s != 429 {
			t.Errorf("after 5 failures: %d, want 429 even with the right password", s)
		}
		// A forged first X-Forwarded-For entry doesn't get around it: the proxy's (last) one counts.
		if s, _ := login("admin@example.com", "correct horse battery", "", "1.2.3.4, 198.51.100.7"); s != 429 {
			t.Errorf("forged forwarded-for: %d, want 429", s)
		}
	})

	if s, _ := login("ADMIN@example.com ", "correct horse battery", "", "203.0.113.9"); s != 303 {
		t.Fatalf("admin login: %d, want 303", s)
	}
	s, body := get()
	if s != 200 || !strings.Contains(body, "App stats") {
		t.Fatalf("signed in: %d", s)
	}
	for _, want := range []string{
		`<div class="value">1</div><div class="label">Meals logged</div>`,
		`<div class="value">1</div><div class="label">Active today</div>`, // the admin site doesn't count as app use
		"Show as table",
	} {
		if !strings.Contains(body, want) {
			t.Errorf("stats page is missing %q", want)
		}
	}

	t.Run("app and admin sessions don't open each other's doors", func(t *testing.T) {
		app := &client{t: t, srv: srv}
		app.signIn("google:admin-sub:admin@example.com")
		req, _ := http.NewRequest("GET", srv.URL+"/admin", nil)
		req.AddCookie(&http.Cookie{Name: "potatoes_admin", Value: app.token})
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		b, _ := io.ReadAll(res.Body)
		res.Body.Close()
		if strings.Contains(string(b), "App stats") {
			t.Error("an admin's app session opened the admin site without the password")
		}

		site, _ := url.Parse(srv.URL + "/admin")
		cookies := jar.Cookies(site)
		if len(cookies) != 1 {
			t.Fatalf("admin cookies: %d, want 1", len(cookies))
		}
		app.token = cookies[0].Value
		if s, _ := app.do("GET", "/me", nil); s != 401 {
			t.Errorf("admin session on the API: %d, want 401", s)
		}
	})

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

func TestAdminSiteNotConfigured(t *testing.T) {
	srv := setupWith(t, api.Options{VerifyGoogle: fakeGoogle})
	res, err := http.Get(srv.URL + "/admin")
	if err != nil {
		t.Fatal(err)
	}
	b, _ := io.ReadAll(res.Body)
	res.Body.Close()
	if !strings.Contains(string(b), "isn’t set up") || strings.Contains(string(b), `name="password"`) {
		t.Error("an unconfigured server should say so instead of showing the form")
	}
}
