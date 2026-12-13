package api

import (
	"context"
	"log/slog"
	"strings"
	"time"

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
