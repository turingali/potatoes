package api

import (
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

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
