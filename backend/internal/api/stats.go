package api

import (
	"context"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"

	"potatoes/backend/internal/db/dbgen"
)

// recordActivity marks the user as active today (UTC). It writes at most once per user per day;
// the in-memory map skips the database for every later request that day.
func (s *Server) recordActivity(ctx context.Context, userID uuid.UUID) {
	today := time.Now().UTC().Format(time.DateOnly)
	if last, ok := s.activeToday.Load(userID); ok && last == today {
		return
	}
	if err := s.q.RecordActivity(ctx, userID); err != nil {
		slog.Warn("record activity", "err", err)
		return
	}
	s.activeToday.Store(userID, today)
}

func (s *Server) isAdmin(u dbgen.User) bool {
	return u.Email != nil && s.admins[strings.ToLower(*u.Email)]
}

type StatsTotals struct {
	Users           int `json:"users" doc:"All accounts"`
	NewUsers7d      int `json:"newUsers7d"`
	NewUsers30d     int `json:"newUsers30d"`
	Active1d        int `json:"active1d" doc:"Users who opened the app today (UTC)"`
	Active7d        int `json:"active7d" doc:"Users active in the last 7 days"`
	Active30d       int `json:"active30d" doc:"Users active in the last 30 days"`
	Meals           int `json:"meals"`
	Meals7d         int `json:"meals7d" doc:"Meals logged in the last 7 days"`
	UsersWithMeals  int `json:"usersWithMeals" doc:"Users who logged at least one meal"`
	Photos          int `json:"photos"`
	PinnedMeals     int `json:"pinnedMeals" doc:"Meals pinned to the Tavern"`
	PinningCooks    int `json:"pinningCooks" doc:"Users who pinned at least one meal"`
	ReturnableUsers int `json:"returnableUsers" doc:"Users who signed up more than a day ago"`
	ReturnedUsers   int `json:"returnedUsers" doc:"Of those, users who came back on a later day"`
}

type StatsDay struct {
	Day         string `json:"day" format:"date" example:"2026-12-13"`
	NewUsers    int    `json:"newUsers"`
	ActiveUsers int    `json:"activeUsers"`
	Meals       int    `json:"meals"`
}

type StatsOutput struct {
	Body struct {
		Totals StatsTotals `json:"totals"`
		Days   []StatsDay  `json:"days" doc:"The last 30 UTC days, oldest first"`
	}
}

func (s *Server) registerStats(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "getStats",
		Method:      http.MethodGet,
		Path:        "/admin/stats",
		Summary:     "App-wide usage numbers (admins only)",
		Tags:        []string{"Admin"},
	}, func(ctx context.Context, _ *struct{}) (*StatsOutput, error) {
		u, err := s.q.GetUserByID(ctx, s.userID(ctx))
		if err != nil {
			return nil, err
		}
		if !s.isAdmin(u) {
			return nil, huma.Error403Forbidden("Only the app's admins can see stats.")
		}
		t, err := s.q.GetStatsTotals(ctx)
		if err != nil {
			return nil, err
		}
		days, err := s.q.GetStatsDaily(ctx)
		if err != nil {
			return nil, err
		}
		out := &StatsOutput{}
		out.Body.Totals = StatsTotals{
			Users: int(t.Users), NewUsers7d: int(t.NewUsers7d), NewUsers30d: int(t.NewUsers30d),
			Active1d: int(t.Active1d), Active7d: int(t.Active7d), Active30d: int(t.Active30d),
			Meals: int(t.Meals), Meals7d: int(t.Meals7d), UsersWithMeals: int(t.UsersWithMeals),
			Photos: int(t.Photos), PinnedMeals: int(t.PinnedMeals), PinningCooks: int(t.PinningCooks),
			ReturnableUsers: int(t.ReturnableUsers), ReturnedUsers: int(t.ReturnedUsers),
		}
		out.Body.Days = make([]StatsDay, len(days))
		for i, d := range days {
			out.Body.Days[i] = StatsDay{
				Day: d.Day.Time.Format(time.DateOnly), NewUsers: int(d.NewUsers),
				ActiveUsers: int(d.ActiveUsers), Meals: int(d.Meals),
			}
		}
		return out, nil
	})
}
