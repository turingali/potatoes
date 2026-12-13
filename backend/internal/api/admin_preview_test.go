package api

import (
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"potatoes/backend/internal/db/dbgen"
)

// Writes a sample stats page to $ADMIN_PREVIEW for eyeballing; skipped otherwise.
func TestAdminPreview(t *testing.T) {
	out := os.Getenv("ADMIN_PREVIEW")
	if out == "" {
		t.Skip()
	}
	page := adminPage{Nonce: "x", Generated: "13 Dec 2026, 15:00 UTC", HasReturnRate: true, ReturnRate: 42,
		Totals: dbgen.GetStatsTotalsRow{Users: 57, NewUsers7d: 9, NewUsers30d: 31, Active1d: 12, Active7d: 30, Active30d: 44,
			Meals: 812, Meals7d: 190, UsersWithMeals: 39, Photos: 230, PinnedMeals: 61, PinningCooks: 14, ReturnableUsers: 50, ReturnedUsers: 21}}
	for c := 0; c < 3; c++ {
		ch := adminChart{Title: []string{"Active users per day", "New sign-ups per day", "Meals logged per day"}[c], Max: 1}
		for i := 0; i < 30; i++ {
			v := (i*7 + c*5) % 13
			if i%9 == 0 {
				v = 0
			}
			ch.Bars = append(ch.Bars, adminBar{Day: time.Date(2026, 11, 14+i, 0, 0, 0, 0, time.UTC).Format(time.DateOnly), Value: v})
			ch.Total += v
			ch.Max = max(ch.Max, v)
		}
		page.Charts = append(page.Charts, ch)
	}
	w := httptest.NewRecorder()
	(&Server{}).renderAdmin(w, "stats.html", page)
	_ = os.WriteFile(out, w.Body.Bytes(), 0o644)
}
