package api

import (
	"context"

	"github.com/google/uuid"

	"potatoes/backend/internal/db/dbgen"
)

// Item is one food inside a meal or saved meal (e.g. "Milk, 200 ml").
type Item struct {
	ID       uuid.UUID `json:"id"`
	Name     string    `json:"name"`
	Amount   float64   `json:"amount"`
	Unit     string    `json:"unit" enum:"g,ml,cup,tbsp,tsp,scoop,piece,serving"`
	Kcal     *int32    `json:"kcal" nullable:"true"`
	ProteinG *float64  `json:"proteinG" nullable:"true"`
	CarbsG   *float64  `json:"carbsG" nullable:"true"`
	FatG     *float64  `json:"fatG" nullable:"true"`
	FiberG   *float64  `json:"fiberG" nullable:"true"`
}

// ItemInput is one item in a create/replace request. Nutrition is optional.
type ItemInput struct {
	Name     string   `json:"name" minLength:"1" maxLength:"200" example:"Oats"`
	Amount   float64  `json:"amount" exclusiveMinimum:"0" example:"60"`
	Unit     string   `json:"unit" enum:"g,ml,cup,tbsp,tsp,scoop,piece,serving" example:"g"`
	Kcal     *int32   `json:"kcal,omitempty" nullable:"true" minimum:"0" maximum:"10000" example:"230"`
	ProteinG *float64 `json:"proteinG,omitempty" nullable:"true" minimum:"0" maximum:"1000"`
	CarbsG   *float64 `json:"carbsG,omitempty" nullable:"true" minimum:"0" maximum:"1000"`
	FatG     *float64 `json:"fatG,omitempty" nullable:"true" minimum:"0" maximum:"1000"`
	FiberG   *float64 `json:"fiberG,omitempty" nullable:"true" minimum:"0" maximum:"1000"`
}

// Totals are the sums over a meal's items. Items without calories are counted, not treated as 0.
type Totals struct {
	Kcal             int32   `json:"kcal"`
	ProteinG         float64 `json:"proteinG"`
	CarbsG           float64 `json:"carbsG"`
	FatG             float64 `json:"fatG"`
	FiberG           float64 `json:"fiberG"`
	ItemsMissingKcal int     `json:"itemsMissingKcal" doc:"How many items have no calorie value"`
}

func totalsOf(items []Item) Totals {
	var t Totals
	for _, it := range items {
		if it.Kcal == nil {
			t.ItemsMissingKcal++
		} else {
			t.Kcal += *it.Kcal
		}
		t.ProteinG += deref(it.ProteinG)
		t.CarbsG += deref(it.CarbsG)
		t.FatG += deref(it.FatG)
		t.FiberG += deref(it.FiberG)
	}
	return t
}

func deref(f *float64) float64 {
	if f == nil {
		return 0
	}
	return *f
}

func fromMealItem(r dbgen.MealItem) Item {
	return Item{r.ID, r.Name, r.Amount, r.Unit, r.Kcal, r.ProteinG, r.CarbsG, r.FatG, r.FiberG}
}

func fromSavedMealItem(r dbgen.SavedMealItem) Item {
	return Item{r.ID, r.Name, r.Amount, r.Unit, r.Kcal, r.ProteinG, r.CarbsG, r.FatG, r.FiberG}
}

// inTx runs fn in a transaction: all writes succeed together or none do.
func (s *Server) inTx(ctx context.Context, fn func(q *dbgen.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck // no-op after Commit
	if err := fn(s.q.WithTx(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
