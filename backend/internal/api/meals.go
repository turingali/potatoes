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

// maxListRange caps how much history one list request can pull.
const maxListRange = 62 * 24 * time.Hour

// Meal is a logged meal: a name, when it was eaten, and the items in it.
type Meal struct {
	ID        uuid.UUID  `json:"id"`
	EatenAt   time.Time  `json:"eatenAt"`
	MealType  string     `json:"mealType" enum:"breakfast,lunch,dinner,snack"`
	Name      string     `json:"name"`
	Note      *string    `json:"note" nullable:"true"`
	Items     []Item     `json:"items"`
	Totals    Totals     `json:"totals"`
	Photo     *Photo     `json:"photo,omitempty" doc:"Absent when the meal has no photo"`
	SharedAt  *time.Time `json:"sharedAt" nullable:"true" doc:"When it was pinned to the Tavern; null if private"`
	CreatedAt time.Time  `json:"createdAt"`
	UpdatedAt time.Time  `json:"updatedAt"`
}

// MealInput is the body for creating or replacing a meal, including all its items.
type MealInput struct {
	EatenAt  time.Time   `json:"eatenAt" doc:"When the meal was eaten (RFC 3339)"`
	MealType string      `json:"mealType" enum:"breakfast,lunch,dinner,snack"`
	Name     string      `json:"name" minLength:"1" maxLength:"200" example:"Oat meal"`
	Note     *string     `json:"note,omitempty" nullable:"true" maxLength:"1000"`
	Items    []ItemInput `json:"items" minItems:"1" maxItems:"50" doc:"Foods in this meal, in display order"`
}

type MealIDParam struct {
	ID string `path:"id" format:"uuid" doc:"Meal ID"`
}

type ListMealsInput struct {
	From time.Time `query:"from" required:"true" doc:"Start of range, inclusive (RFC 3339)" example:"2026-12-08T00:00:00+05:00"`
	To   time.Time `query:"to" required:"true" doc:"End of range, exclusive (RFC 3339). Max 62 days after from." example:"2026-12-09T00:00:00+05:00"`
}

type ListMealsOutput struct {
	Body struct {
		Meals []Meal `json:"meals"`
	}
}

type MealOutput struct {
	Body Meal
}

type CreateMealInput struct {
	Body MealInput
}

type UpdateMealInput struct {
	MealIDParam
	Body MealInput
}

func (s *Server) registerMeals(api huma.API) {
	tags := []string{"Meals"}

	huma.Register(api, huma.Operation{
		OperationID: "listMeals",
		Method:      http.MethodGet,
		Path:        "/meals",
		Summary:     "List meals in a time range",
		Description: "The app sends the start and end of a local day to get that day's meals, ordered by time.",
		Tags:        tags,
	}, s.listMeals)

	huma.Register(api, huma.Operation{
		OperationID:   "createMeal",
		Method:        http.MethodPost,
		Path:          "/meals",
		Summary:       "Log a meal with its items",
		Tags:          tags,
		DefaultStatus: http.StatusCreated,
	}, s.createMeal)

	huma.Register(api, huma.Operation{
		OperationID: "getMeal",
		Method:      http.MethodGet,
		Path:        "/meals/{id}",
		Summary:     "Get a meal",
		Tags:        tags,
	}, s.getMeal)

	huma.Register(api, huma.Operation{
		OperationID: "updateMeal",
		Method:      http.MethodPut,
		Path:        "/meals/{id}",
		Summary:     "Replace a meal and its items",
		Tags:        tags,
	}, s.updateMeal)

	huma.Register(api, huma.Operation{
		OperationID:   "deleteMeal",
		Method:        http.MethodDelete,
		Path:          "/meals/{id}",
		Summary:       "Delete a meal",
		Tags:          tags,
		DefaultStatus: http.StatusNoContent,
	}, s.deleteMeal)
}

func (s *Server) listMeals(ctx context.Context, in *ListMealsInput) (*ListMealsOutput, error) {
	if !in.To.After(in.From) {
		return nil, huma.Error422UnprocessableEntity("'to' must be after 'from'")
	}
	if in.To.Sub(in.From) > maxListRange {
		return nil, huma.Error422UnprocessableEntity("range must be 62 days or less")
	}
	rows, err := s.q.ListMeals(ctx, dbgen.ListMealsParams{
		UserID:   s.userID(ctx),
		FromTime: in.From,
		ToTime:   in.To,
	})
	if err != nil {
		return nil, err
	}
	meals, err := s.loadMeals(ctx, s.q, rows)
	if err != nil {
		return nil, err
	}
	out := &ListMealsOutput{}
	out.Body.Meals = meals
	return out, nil
}

func (s *Server) createMeal(ctx context.Context, in *CreateMealInput) (*MealOutput, error) {
	b := in.Body
	var meal Meal
	err := s.inTx(ctx, func(q *dbgen.Queries) error {
		row, err := q.CreateMeal(ctx, dbgen.CreateMealParams{
			UserID:   s.userID(ctx),
			EatenAt:  b.EatenAt,
			MealType: b.MealType,
			Name:     b.Name,
			Note:     b.Note,
		})
		if err != nil {
			return err
		}
		items, err := insertMealItems(ctx, q, row.ID, b.Items)
		if err != nil {
			return err
		}
		meal = toMeal(row, items)
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &MealOutput{Body: meal}, nil
}

func (s *Server) getMeal(ctx context.Context, in *MealIDParam) (*MealOutput, error) {
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return nil, mealNotFound()
	}
	row, err := s.q.GetMeal(ctx, dbgen.GetMealParams{ID: id, UserID: s.userID(ctx)})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, mealNotFound()
	}
	if err != nil {
		return nil, err
	}
	return s.mealOutput(ctx, row)
}

func (s *Server) updateMeal(ctx context.Context, in *UpdateMealInput) (*MealOutput, error) {
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return nil, mealNotFound()
	}
	b := in.Body
	var row dbgen.Meal
	err = s.inTx(ctx, func(q *dbgen.Queries) error {
		var err error
		row, err = q.UpdateMeal(ctx, dbgen.UpdateMealParams{
			ID:       id,
			UserID:   s.userID(ctx),
			EatenAt:  b.EatenAt,
			MealType: b.MealType,
			Name:     b.Name,
			Note:     b.Note,
		})
		if err != nil {
			return err
		}
		if err := q.DeleteMealItems(ctx, id); err != nil {
			return err
		}
		_, err = insertMealItems(ctx, q, id, b.Items)
		return err
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, mealNotFound()
	}
	if err != nil {
		return nil, err
	}
	return s.mealOutput(ctx, row)
}

func (s *Server) deleteMeal(ctx context.Context, in *MealIDParam) (*struct{}, error) {
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return nil, mealNotFound()
	}
	// Photo rows go with the meal (cascade); collect their files first.
	photos, err := s.q.ListMealPhotos(ctx, []uuid.UUID{id})
	if err != nil {
		return nil, err
	}
	n, err := s.q.DeleteMeal(ctx, dbgen.DeleteMealParams{ID: id, UserID: s.userID(ctx)})
	if err != nil {
		return nil, err
	}
	if n == 0 {
		return nil, mealNotFound()
	}
	keys := make([]string, len(photos))
	for i, p := range photos {
		keys[i] = p.StorageKey
	}
	s.deletePhotoFiles(keys)
	return nil, nil
}

func mealNotFound() error { return huma.Error404NotFound("meal not found") }

// loadMeals loads the items and photos for all given meals in two queries.
func (s *Server) loadMeals(ctx context.Context, q *dbgen.Queries, rows []dbgen.Meal) ([]Meal, error) {
	ids := make([]uuid.UUID, len(rows))
	for i, r := range rows {
		ids[i] = r.ID
	}
	itemRows, err := q.ListMealItems(ctx, ids)
	if err != nil {
		return nil, err
	}
	byMeal := make(map[uuid.UUID][]Item, len(rows))
	for _, it := range itemRows {
		byMeal[it.MealID] = append(byMeal[it.MealID], fromMealItem(it))
	}
	photos, err := s.mealPhotos(ctx, q, ids)
	if err != nil {
		return nil, err
	}
	meals := make([]Meal, len(rows))
	for i, r := range rows {
		meals[i] = toMeal(r, byMeal[r.ID])
		meals[i].Photo = photos[r.ID]
	}
	return meals, nil
}

func insertMealItems(ctx context.Context, q *dbgen.Queries, mealID uuid.UUID, in []ItemInput) ([]Item, error) {
	items := make([]Item, 0, len(in))
	for i, it := range in {
		row, err := q.InsertMealItem(ctx, dbgen.InsertMealItemParams{
			MealID:   mealID,
			Position: int32(i),
			Name:     it.Name,
			Amount:   it.Amount,
			Unit:     it.Unit,
			Kcal:     it.Kcal,
			ProteinG: it.ProteinG,
			CarbsG:   it.CarbsG,
			FatG:     it.FatG,
			FiberG:   it.FiberG,
		})
		if err != nil {
			return nil, err
		}
		items = append(items, fromMealItem(row))
	}
	return items, nil
}

func toMeal(r dbgen.Meal, items []Item) Meal {
	if items == nil {
		items = []Item{}
	}
	return Meal{
		ID:        r.ID,
		EatenAt:   r.EatenAt.UTC(),
		MealType:  r.MealType,
		Name:      r.Name,
		Note:      r.Note,
		Items:     items,
		Totals:    totalsOf(items),
		SharedAt:  timePtr(r.SharedAt),
		CreatedAt: r.CreatedAt.UTC(),
		UpdatedAt: r.UpdatedAt.UTC(),
	}
}
