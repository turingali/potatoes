package api_test

import (
	"testing"

	"potatoes/backend/internal/api"
)

func TestStats(t *testing.T) {
	srv := setupWith(t, api.Options{VerifyGoogle: fakeGoogle, AdminEmails: []string{" Admin@Example.com "}})
	admin := &client{t: t, srv: srv}
	bob := &client{t: t, srv: srv}

	if !admin.signIn("google:admin-sub:admin@example.com")["isAdmin"].(bool) {
		t.Error("admin isn't flagged as admin")
	}
	if bob.signIn("google:bob-sub:bob@example.com")["isAdmin"].(bool) {
		t.Error("bob is flagged as admin")
	}
	bob.do("POST", "/meals", meal("Bob oats"))
	bob.do("GET", "/me", nil) // a second request the same day still counts once

	if s, _ := bob.do("GET", "/admin/stats", nil); s != 403 {
		t.Errorf("non-admin stats: %d, want 403", s)
	}
	s, out := admin.do("GET", "/admin/stats", nil)
	if s != 200 {
		t.Fatalf("admin stats: %d %v", s, out)
	}
	tot := out["totals"].(map[string]any)
	for k, want := range map[string]float64{"users": 2, "active1d": 2, "active30d": 2, "meals": 1, "usersWithMeals": 1, "newUsers7d": 2} {
		if tot[k] != want {
			t.Errorf("%s = %v, want %v", k, tot[k], want)
		}
	}
	days := out["days"].([]any)
	if len(days) != 30 {
		t.Fatalf("got %d days, want 30", len(days))
	}
	today := days[29].(map[string]any)
	if today["activeUsers"] != 2.0 || today["newUsers"] != 2.0 || today["meals"] != 1.0 {
		t.Errorf("today = %v", today)
	}
}
