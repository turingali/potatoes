package api

import (
	"context"
	"crypto/rand"
	"embed"
	"encoding/base64"
	"errors"
	"fmt"
	"html/template"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"

	"potatoes/backend/internal/db/dbgen"
)

// The admin site: plain server-rendered pages at /admin, separate from the mobile app.
// Sign-in is an email (one of ADMIN_EMAILS) and a password checked against a bcrypt hash
// (ADMIN_PASSWORD_HASH). Failed attempts are rate-limited; the session lives in an HttpOnly
// cookie scoped to /admin.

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
	Nonce string
	// LoginReady is false when ADMIN_PASSWORD_HASH or ADMIN_EMAILS isn't set.
	LoginReady    bool
	Email         string
	Error         string
	User          *dbgen.User
	Totals        dbgen.GetStatsTotalsRow
	ReturnRate    int
	HasReturnRate bool
	Charts        []adminChart
	Generated     string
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
	page := adminPage{Nonce: adminHeaders(w), LoginReady: s.adminLoginReady()}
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

func (s *Server) adminLoginReady() bool {
	return len(s.adminPasswordHash) > 0 && len(s.admins) > 0
}

// dummyHash is compared against when the email isn't an admin, so a wrong email takes as long
// as a wrong password and doesn't reveal which admin emails exist.
var dummyHash, _ = bcrypt.GenerateFromPassword([]byte("not-the-password"), bcrypt.DefaultCost)

func (s *Server) adminLogin(w http.ResponseWriter, r *http.Request) {
	page := adminPage{Nonce: adminHeaders(w), LoginReady: s.adminLoginReady()}
	fail := func(status int, msg string) {
		w.WriteHeader(status)
		page.Error = msg
		s.renderAdmin(w, "login.html", page)
	}
	if !s.sameOrigin(r) {
		fail(http.StatusForbidden, "Cross-site request refused.")
		return
	}
	if !page.LoginReady {
		fail(http.StatusServiceUnavailable, "Admin sign-in isn't set up on this server.")
		return
	}
	ip := clientIP(r)
	if wait := s.adminLimiter.blocked(ip); wait > 0 {
		fail(http.StatusTooManyRequests, fmt.Sprintf("Too many attempts. Try again in %d minutes.", int(wait.Minutes())+1))
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
	email := strings.ToLower(strings.TrimSpace(r.PostFormValue("email")))
	password := r.PostFormValue("password")
	page.Email = email

	hash := dummyHash
	if s.admins[email] {
		hash = s.adminPasswordHash
	}
	if bcrypt.CompareHashAndPassword(hash, []byte(password)) != nil || !s.admins[email] {
		s.adminLimiter.fail(ip)
		slog.Warn("admin sign-in failed", "client", ip)
		fail(http.StatusUnauthorized, "That email and password don’t match.")
		return
	}
	s.adminLimiter.succeed(ip)

	user, err := s.adminAccount(r.Context(), email)
	if err != nil {
		slog.Error("admin account", "err", err)
		fail(http.StatusInternalServerError, "Couldn’t sign you in right now.")
		return
	}
	token, err := s.newSession(r.Context(), user.ID)
	if err != nil {
		slog.Error("admin session", "err", err)
		fail(http.StatusInternalServerError, "Couldn’t sign you in right now.")
		return
	}
	http.SetCookie(w, &http.Cookie{
		Name: adminCookie, Value: token, Path: "/admin",
		MaxAge:   int((7 * 24 * time.Hour).Seconds()),
		HttpOnly: true, Secure: strings.HasPrefix(s.publicURL, "https://"), SameSite: http.SameSiteLaxMode,
	})
	http.Redirect(w, r, "/admin", http.StatusSeeOther)
}

// adminAccount is the potatoes account for an admin email (sessions belong to a user).
// It's made if it doesn't exist yet; signing in to the app with Google later links to it by email.
func (s *Server) adminAccount(ctx context.Context, email string) (dbgen.User, error) {
	u, err := s.q.GetUserByEmail(ctx, email)
	if errors.Is(err, pgx.ErrNoRows) {
		return s.q.CreateUser(ctx, dbgen.CreateUserParams{Email: &email})
	}
	return u, err
}

// clientIP is the caller's address. Behind Railway's proxy that's the last X-Forwarded-For entry
// (the one the proxy added); earlier entries can be forged by the client.
func clientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		return strings.TrimSpace(parts[len(parts)-1])
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// loginLimiter locks an address out after 5 failed sign-ins for 15 minutes, and locks everyone
// out for 15 minutes after 20 failures in total (someone spreading guesses over many addresses).
type loginLimiter struct {
	mu     sync.Mutex
	perIP  map[string]*failures
	global failures
}

type failures struct {
	count int
	since time.Time
}

const (
	loginWindow    = 15 * time.Minute
	loginMaxPerIP  = 5
	loginMaxGlobal = 20
)

func (f *failures) active(now time.Time) bool { return now.Sub(f.since) < loginWindow }

func (l *loginLimiter) blocked(ip string) time.Duration {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	if l.global.active(now) && l.global.count >= loginMaxGlobal {
		return loginWindow - now.Sub(l.global.since)
	}
	if f := l.perIP[ip]; f != nil && f.active(now) && f.count >= loginMaxPerIP {
		return loginWindow - now.Sub(f.since)
	}
	return 0
}

func (l *loginLimiter) fail(ip string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	if l.perIP == nil {
		l.perIP = map[string]*failures{}
	}
	for k, f := range l.perIP { // forget old entries so the map can't grow forever
		if !f.active(now) {
			delete(l.perIP, k)
		}
	}
	f := l.perIP[ip]
	if f == nil {
		f = &failures{since: now}
		l.perIP[ip] = f
	}
	f.count++
	if !l.global.active(now) {
		l.global = failures{since: now}
	}
	l.global.count++
}

func (l *loginLimiter) succeed(ip string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.perIP, ip)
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
// Browsers say where a request came from in Sec-Fetch-Site; older ones only send Origin, which
// must then match the host the request was sent to. Origin "null" (privacy modes) is only trusted
// when Sec-Fetch-Site vouches for it.
func (s *Server) sameOrigin(r *http.Request) bool {
	if site := r.Header.Get("Sec-Fetch-Site"); site != "" {
		return site == "same-origin" || site == "none"
	}
	origin := r.Header.Get("Origin")
	if origin == "" {
		return true // not a browser form or fetch
	}
	u, err := url.Parse(origin)
	if err != nil || u.Host == "" {
		return false
	}
	if u.Host == r.Host {
		return true
	}
	pub, err := url.Parse(s.publicURL)
	return err == nil && u.Host == pub.Host
}

// adminHeaders sets the page's security headers and returns the CSP nonce for its inline script and style.
func adminHeaders(w http.ResponseWriter) string {
	raw := make([]byte, 16)
	_, _ = rand.Read(raw)
	nonce := base64.StdEncoding.EncodeToString(raw)
	h := w.Header()
	h.Set("Content-Security-Policy", strings.Join([]string{
		"default-src 'none'",
		"style-src 'nonce-" + nonce + "'",
		"img-src 'self' data:",
		"form-action 'self'",
		"frame-ancestors 'none'",
		"base-uri 'none'",
	}, "; "))
	h.Set("Cache-Control", "no-store")
	h.Set("Referrer-Policy", "same-origin")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Content-Type", "text/html; charset=utf-8")
	return nonce
}

func (s *Server) renderAdmin(w http.ResponseWriter, name string, page adminPage) {
	if err := adminTemplates.ExecuteTemplate(w, name, page); err != nil {
		slog.Error("render admin", "template", name, "err", err)
	}
}
