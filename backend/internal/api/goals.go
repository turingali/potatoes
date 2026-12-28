package api

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"potatoes/backend/internal/db/dbgen"
)

// Goals are what a person aims to eat in a day.
type Goals struct {
	Kcal     int32 `json:"kcal" minimum:"800" maximum:"10000"`
	ProteinG int32 `json:"proteinG" minimum:"1" maximum:"1000"`
	CarbsG   int32 `json:"carbsG" minimum:"1" maximum:"1000"`
	FatG     int32 `json:"fatG" minimum:"1" maximum:"1000"`
	FiberG   int32 `json:"fiberG" minimum:"1" maximum:"1000"`
}

// goalsOf returns nil until the person has set their goals. The database keeps all five or none.
func goalsOf(u dbgen.User) *Goals {
	if u.DailyKcalGoal == nil || u.DailyProteinGoal == nil || u.DailyCarbsGoal == nil ||
		u.DailyFatGoal == nil || u.DailyFiberGoal == nil {
		return nil
	}
	return &Goals{
		Kcal: *u.DailyKcalGoal, ProteinG: *u.DailyProteinGoal, CarbsG: *u.DailyCarbsGoal,
		FatG: *u.DailyFatGoal, FiberG: *u.DailyFiberGoal,
	}
}

type SetGoalsInput struct{ Body Goals }

func (s *Server) registerGoals(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "setGoals", Method: http.MethodPut, Path: "/me/goals",
		Summary: "Set your daily goals", Tags: []string{"Auth"},
	}, func(ctx context.Context, in *SetGoalsInput) (*MeOutput, error) {
		g := in.Body
		u, err := s.q.SetGoals(ctx, dbgen.SetGoalsParams{
			ID: s.userID(ctx), Kcal: &g.Kcal, ProteinG: &g.ProteinG, CarbsG: &g.CarbsG, FatG: &g.FatG, FiberG: &g.FiberG,
		})
		if err != nil {
			return nil, err
		}
		return &MeOutput{Body: s.toUser(u)}, nil
	})
}
