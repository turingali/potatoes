package api

import (
	"context"
	"crypto/rand"
	"embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"html/template"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"potatoes/backend/internal/db/dbgen"
)

// The admin site: plain server-rendered pages at /admin, separate from the mobile app.
// Sign-in is "Sign in with Google" (Google Identity Services) for the emails in ADMIN_EMAILS;
// the session lives in an HttpOnly cookie scoped to /admin.

//go:embed admin_templates/*.html
var adminFS embed.FS

var adminTemplates = template.Must(template.New("").Funcs(template.FuncMap{
	"pct": func(v, max int) int {
		if max <= 0 || v <= 0 {
			return 0
		}
		return max1(v * 100 / max)
	},
	"shortDay": func(d string) string {
		t, err := time.Parse(time.DateOnly, d)
		if err != nil {
			return d
		}
		return t.Format("Mon 2 Jan")
	},
}).ParseFS(adminFS, "admin_templates/*.html"))

func max1(v int) int {
	if v < 1 {
		return 1
	}
	return v
}

const adminCookie = "potatoes_admin"

func (s *Server) registerAdminSite(mux *http.ServeMux) {
	mux.HandleFunc("GET /admin", s.adminHome)
	mux.HandleFunc("GET /admin/{$}", s.adminHome)
	mux.HandleFunc("POST /admin/login", s.adminLogin)
	mux.HandleFunc("POST /admin/logout", s.adminLogout)
}

// adminUser returns the signed-in admin for this request, or nil.
func (s *Server) adminUser(r *http.Request) *dbgen.User {
	c, err := r.Cookie(adminCookie)
	if err != nil || c.Value == "" {
		return nil
	}
	sess, err := s.q.GetActiveSession(r.Context(), hashToken(c.Value))
	if err != nil {
		return nil
	}
	u, err := s.q.GetUserByID(r.Context(), sess.UserID)
	if err != nil || !s.isAdmin(u) {
		return nil
	}
	return &u
}

type adminPage struct {
	Nonce          string
	GoogleClientID string
	User           *dbgen.User
	Totals         dbgen.GetStatsTotalsRow
	ReturnRate     int
	HasReturnRate  bool
	Charts         []adminChart
	Generated      string
}

type adminChart struct {
	Title string
	Max   int
	Total int
	Bars  []adminBar
}

type adminBar struct {
	Day   string
	Value int
}

func (s *Server) adminHome(w http.ResponseWriter, r *http.Request) {
	page := adminPage{Nonce: adminHeaders(w), GoogleClientID: s.googleWebClientID}
	u := s.adminUser(r)
	if u == nil {
		s.renderAdmin(w, "login.html", page)
		return
	}
	page.User = u
	if err := s.loadAdminStats(r.Context(), &page); err != nil {
		slog.Error("admin stats", "err", err)
		http.Error(w, "Couldn't load stats right now.", http.StatusInternalServerError)
		return
	}
	s.renderAdmin(w, "stats.html", page)
}

func (s *Server) loadAdminStats(ctx context.Context, page *adminPage) error {
	t, err := s.q.GetStatsTotals(ctx)
	if err != nil {
		return err
	}
	days, err := s.q.GetStatsDaily(ctx)
	if err != nil {
		return err
	}
	page.Totals = t
	if t.ReturnableUsers > 0 {
		page.HasReturnRate = true
		page.ReturnRate = int(t.ReturnedUsers) * 100 / int(t.ReturnableUsers)
	}
	charts := []struct {
		title string
		pick  func(dbgen.GetStatsDailyRow) int32
	}{
		{"Active users per day", func(d dbgen.GetStatsDailyRow) int32 { return d.ActiveUsers }},
		{"New sign-ups per day", func(d dbgen.GetStatsDailyRow) int32 { return d.NewUsers }},
		{"Meals logged per day", func(d dbgen.GetStatsDailyRow) int32 { return d.Meals }},
	}
	for _, c := range charts {
		ch := adminChart{Title: c.title, Max: 1}
		for _, d := range days {
			v := int(c.pick(d))
			ch.Bars = append(ch.Bars, adminBar{Day: d.Day.Time.Format(time.DateOnly), Value: v})
			ch.Total += v
			ch.Max = max(ch.Max, v)
		}
		page.Charts = append(page.Charts, ch)
	}
	page.Generated = time.Now().UTC().Format("2 Jan 2006, 15:04 UTC")
	return nil
}

func (s *Server) adminLogin(w http.ResponseWriter, r *http.Request) {
	if !s.sameOrigin(r) {
		http.Error(w, "Cross-site request refused.", http.StatusForbidden)
		return
	}
	if s.verifyGoogle == nil {
		http.Error(w, "Google sign-in isn't configured on this server.", http.StatusServiceUnavailable)
		return
	}
	var body struct {
		Credential string `json:"credential"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&body); err != nil || body.Credential == "" {
		http.Error(w, "Missing Google credential.", http.StatusBadRequest)
		return
	}
	id, err := s.verifyGoogle(r.Context(), body.Credential)
	if err != nil {
		http.Error(w, "Google sign-in failed. Try again.", http.StatusUnauthorized)
		return
	}
	// Check before touching the database, so non-admins never get an account from this page.
	if id.Email == "" || !s.admins[strings.ToLower(id.Email)] {
		slog.Warn("admin sign-in refused", "subject", id.Subject)
		http.Error(w, "This Google account isn't an admin of potatoes.", http.StatusForbidden)
		return
	}
	user, err := s.resolveIdentity(r.Context(), *id, nil)
	if err != nil {
		slog.Error("admin sign-in", "err", err)
		http.Error(w, "Couldn't sign you in right now.", http.StatusInternalServerError)
		return
	}
	token, err := s.newSession(r.Context(), user.ID)
	if err != nil {
		slog.Error("admin session", "err", err)
		http.Error(w, "Couldn't sign you in right now.", http.StatusInternalServerError)
		return
	}
	http.SetCookie(w, &http.Cookie{
		Name: adminCookie, Value: token, Path: "/admin",
		MaxAge:   int((7 * 24 * time.Hour).Seconds()),
		HttpOnly: true, Secure: strings.HasPrefix(s.publicURL, "https://"), SameSite: http.SameSiteLaxMode,
	})
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) adminLogout(w http.ResponseWriter, r *http.Request) {
	if !s.sameOrigin(r) {
		http.Error(w, "Cross-site request refused.", http.StatusForbidden)
		return
	}
	if c, err := r.Cookie(adminCookie); err == nil && c.Value != "" {
		sess, err := s.q.GetActiveSession(r.Context(), hashToken(c.Value))
		if err == nil {
			if err := s.q.DeleteSession(r.Context(), sess.ID); err != nil {
				slog.Warn("admin logout", "err", err)
			}
		} else if !errors.Is(err, pgx.ErrNoRows) {
			slog.Warn("admin logout lookup", "err", err)
		}
	}
	http.SetCookie(w, &http.Cookie{Name: adminCookie, Value: "", Path: "/admin", MaxAge: -1, HttpOnly: true})
	http.Redirect(w, r, "/admin", http.StatusSeeOther)
}

// sameOrigin refuses state-changing requests sent from other sites (on top of the SameSite cookie).
func (s *Server) sameOrigin(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return r.Header.Get("Sec-Fetch-Site") != "cross-site"
	}
	pub, err := url.Parse(s.publicURL)
	return err == nil && origin == pub.Scheme+"://"+pub.Host
}

// adminHeaders sets the page's security headers and returns the CSP nonce for its inline script and style.
func adminHeaders(w http.ResponseWriter) string {
	raw := make([]byte, 16)
	_, _ = rand.Read(raw)
	nonce := base64.StdEncoding.EncodeToString(raw)
	h := w.Header()
	h.Set("Content-Security-Policy", strings.Join([]string{
		"default-src 'none'",
		"script-src 'nonce-" + nonce + "' https://accounts.google.com/gsi/client",
		"style-src 'nonce-" + nonce + "' https://accounts.google.com/gsi/style",
		"frame-src https://accounts.google.com/gsi/",
		"connect-src 'self' https://accounts.google.com/gsi/",
		"img-src 'self' data:",
		"form-action 'self'",
		"frame-ancestors 'none'",
		"base-uri 'none'",
	}, "; "))
	h.Set("Cache-Control", "no-store")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Content-Type", "text/html; charset=utf-8")
	return nonce
}

func (s *Server) renderAdmin(w http.ResponseWriter, name string, page adminPage) {
	if err := adminTemplates.ExecuteTemplate(w, name, page); err != nil {
		slog.Error("render admin", "template", name, "err", err)
	}
}
