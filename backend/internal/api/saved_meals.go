package api

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"potatoes/backend/internal/db/dbgen"
)

// SavedMeal is a reusable meal template (e.g. "Oat meal" = oats + milk + whey).
// It has no time or meal type — those come from when it's logged.
type SavedMeal struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	Items     []Item    `json:"items"`
	Totals    Totals    `json:"totals"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type SavedMealInput struct {
	Name  string      `json:"name" minLength:"1" maxLength:"200" example:"Oat meal"`
	Items []ItemInput `json:"items" minItems:"1" maxItems:"50"`
}

type SavedMealIDParam struct {
	ID string `path:"id" format:"uuid" doc:"Saved meal ID"`
}

type ListSavedMealsOutput struct {
	Body struct {
		SavedMeals []SavedMeal `json:"savedMeals"`
	}
}

type SavedMealOutput struct {
	Body SavedMeal
}

type CreateSavedMealInput struct {
	Body SavedMealInput
}

type UpdateSavedMealInput struct {
	SavedMealIDParam
	Body SavedMealInput
}

func (s *Server) registerSavedMeals(api huma.API) {
	tags := []string{"Saved meals"}

	huma.Register(api, huma.Operation{
		OperationID: "listSavedMeals",
		Method:      http.MethodGet,
		Path:        "/saved-meals",
		Summary:     "List saved meals (A–Z)",
		Tags:        tags,
	}, s.listSavedMeals)

	huma.Register(api, huma.Operation{
		OperationID:   "createSavedMeal",
		Method:        http.MethodPost,
		Path:          "/saved-meals",
		Summary:       "Save a meal for quick logging",
		Tags:          tags,
		DefaultStatus: http.StatusCreated,
	}, s.createSavedMeal)

	huma.Register(api, huma.Operation{
		OperationID: "getSavedMeal",
		Method:      http.MethodGet,
		Path:        "/saved-meals/{id}",
		Summary:     "Get a saved meal",
		Tags:        tags,
	}, s.getSavedMeal)

	huma.Register(api, huma.Operation{
		OperationID: "updateSavedMeal",
		Method:      http.MethodPut,
		Path:        "/saved-meals/{id}",
		Summary:     "Replace a saved meal and its items",
		Tags:        tags,
	}, s.updateSavedMeal)

	huma.Register(api, huma.Operation{
		OperationID:   "deleteSavedMeal",
		Method:        http.MethodDelete,
		Path:          "/saved-meals/{id}",
		Summary:       "Delete a saved meal",
		Description:   "Meals already logged from it are not affected.",
		Tags:          tags,
		DefaultStatus: http.StatusNoContent,
	}, s.deleteSavedMeal)
}

func (s *Server) listSavedMeals(ctx context.Context, _ *struct{}) (*ListSavedMealsOutput, error) {
	rows, err := s.q.ListSavedMeals(ctx, s.userID(ctx))
	if err != nil {
		return nil, err
	}
	saved, err := withSavedMealItems(ctx, s.q, rows)
	if err != nil {
		return nil, err
	}
	out := &ListSavedMealsOutput{}
	out.Body.SavedMeals = saved
	return out, nil
}

func (s *Server) createSavedMeal(ctx context.Context, in *CreateSavedMealInput) (*SavedMealOutput, error) {
	var saved SavedMeal
	err := s.inTx(ctx, func(q *dbgen.Queries) error {
		row, err := q.CreateSavedMeal(ctx, dbgen.CreateSavedMealParams{
			UserID: s.userID(ctx),
			Name:   in.Body.Name,
		})
		if err != nil {
			return err
		}
		items, err := insertSavedMealItems(ctx, q, row.ID, in.Body.Items)
		if err != nil {
			return err
		}
		saved = toSavedMeal(row, items)
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &SavedMealOutput{Body: saved}, nil
}

func (s *Server) getSavedMeal(ctx context.Context, in *SavedMealIDParam) (*SavedMealOutput, error) {
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return nil, savedMealNotFound()
	}
	row, err := s.q.GetSavedMeal(ctx, dbgen.GetSavedMealParams{ID: id, UserID: s.userID(ctx)})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, savedMealNotFound()
	}
	if err != nil {
		return nil, err
	}
	saved, err := withSavedMealItems(ctx, s.q, []dbgen.SavedMeal{row})
	if err != nil {
		return nil, err
	}
	return &SavedMealOutput{Body: saved[0]}, nil
}

func (s *Server) updateSavedMeal(ctx context.Context, in *UpdateSavedMealInput) (*SavedMealOutput, error) {
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return nil, savedMealNotFound()
	}
	var saved SavedMeal
	err = s.inTx(ctx, func(q *dbgen.Queries) error {
		row, err := q.UpdateSavedMeal(ctx, dbgen.UpdateSavedMealParams{
			ID:     id,
			UserID: s.userID(ctx),
			Name:   in.Body.Name,
		})
		if err != nil {
			return err
		}
		if err := q.DeleteSavedMealItems(ctx, id); err != nil {
			return err
		}
		items, err := insertSavedMealItems(ctx, q, id, in.Body.Items)
		if err != nil {
			return err
		}
		saved = toSavedMeal(row, items)
		return nil
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, savedMealNotFound()
	}
	if err != nil {
		return nil, err
	}
	return &SavedMealOutput{Body: saved}, nil
}

func (s *Server) deleteSavedMeal(ctx context.Context, in *SavedMealIDParam) (*struct{}, error) {
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return nil, savedMealNotFound()
	}
	n, err := s.q.DeleteSavedMeal(ctx, dbgen.DeleteSavedMealParams{ID: id, UserID: s.userID(ctx)})
	if err != nil {
		return nil, err
	}
	if n == 0 {
		return nil, savedMealNotFound()
	}
	return nil, nil
}

func savedMealNotFound() error { return huma.Error404NotFound("saved meal not found") }

func withSavedMealItems(ctx context.Context, q *dbgen.Queries, rows []dbgen.SavedMeal) ([]SavedMeal, error) {
	ids := make([]uuid.UUID, len(rows))
	for i, r := range rows {
		ids[i] = r.ID
	}
	itemRows, err := q.ListSavedMealItems(ctx, ids)
	if err != nil {
		return nil, err
	}
	bySaved := make(map[uuid.UUID][]Item, len(rows))
	for _, it := range itemRows {
		bySaved[it.SavedMealID] = append(bySaved[it.SavedMealID], fromSavedMealItem(it))
	}
	saved := make([]SavedMeal, len(rows))
	for i, r := range rows {
		saved[i] = toSavedMeal(r, bySaved[r.ID])
	}
	return saved, nil
}

func insertSavedMealItems(ctx context.Context, q *dbgen.Queries, savedID uuid.UUID, in []ItemInput) ([]Item, error) {
	items := make([]Item, 0, len(in))
	for i, it := range in {
		row, err := q.InsertSavedMealItem(ctx, dbgen.InsertSavedMealItemParams{
			SavedMealID: savedID,
			Position:    int32(i),
			Name:        it.Name,
			Amount:      it.Amount,
			Unit:        it.Unit,
			Kcal:        it.Kcal,
			ProteinG:    it.ProteinG,
			CarbsG:      it.CarbsG,
			FatG:        it.FatG,
			FiberG:      it.FiberG,
		})
		if err != nil {
			return nil, err
		}
		items = append(items, fromSavedMealItem(row))
	}
	return items, nil
}

func toSavedMeal(r dbgen.SavedMeal, items []Item) SavedMeal {
	if items == nil {
		items = []Item{}
	}
	return SavedMeal{
		ID:        r.ID,
		Name:      r.Name,
		Items:     items,
		Totals:    totalsOf(items),
		CreatedAt: r.CreatedAt.UTC(),
		UpdatedAt: r.UpdatedAt.UTC(),
	}
}
