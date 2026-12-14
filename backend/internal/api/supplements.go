package api

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"potatoes/backend/internal/db/dbgen"
)

// ---- Types ----

type SupplementCategory struct {
	Slug        string   `json:"slug" example:"whey"`
	Name        string   `json:"name" example:"Whey protein"`
	DefaultUnit string   `json:"defaultUnit" enum:"g,mg,ml,scoop,tablet,capsule"`
	DefaultDose float64  `json:"defaultDose" example:"1"`
	Brands      []string `json:"brands" doc:"Suggested brands, most popular first. Any brand name is accepted."`
}

// Supplement is one entry in the user's stack, e.g. "MuscleBlaze Creatine, 5 g".
type Supplement struct {
	ID           uuid.UUID `json:"id"`
	Category     string    `json:"category" doc:"Category slug from the catalog"`
	CategoryName string    `json:"categoryName"`
	Brand        string    `json:"brand"`
	ProductName  *string   `json:"productName" nullable:"true"`
	DisplayName  string    `json:"displayName" doc:"Brand + product (or category), e.g. \"Avvatar Whey protein\""`
	DoseAmount   float64   `json:"doseAmount"`
	DoseUnit     string    `json:"doseUnit" enum:"g,mg,ml,scoop,tablet,capsule"`
	Kcal         *int32    `json:"kcal" nullable:"true" doc:"Per dose"`
	ProteinG     *float64  `json:"proteinG" nullable:"true"`
	CarbsG       *float64  `json:"carbsG" nullable:"true"`
	FatG         *float64  `json:"fatG" nullable:"true"`
	FiberG       *float64  `json:"fiberG" nullable:"true"`
	CreatedAt    time.Time `json:"createdAt"`
	UpdatedAt    time.Time `json:"updatedAt"`
}

type SupplementInput struct {
	Category    string   `json:"category" minLength:"1" example:"creatine" doc:"Category slug from GET /supplement-catalog"`
	Brand       string   `json:"brand" minLength:"1" maxLength:"100" example:"MuscleBlaze"`
	ProductName *string  `json:"productName,omitempty" nullable:"true" maxLength:"100" example:"Creatine Monohydrate"`
	DoseAmount  float64  `json:"doseAmount" exclusiveMinimum:"0" example:"5"`
	DoseUnit    string   `json:"doseUnit" enum:"g,mg,ml,scoop,tablet,capsule" example:"g"`
	Kcal        *int32   `json:"kcal,omitempty" nullable:"true" minimum:"0" maximum:"10000"`
	ProteinG    *float64 `json:"proteinG,omitempty" nullable:"true" minimum:"0" maximum:"1000"`
	CarbsG      *float64 `json:"carbsG,omitempty" nullable:"true" minimum:"0" maximum:"1000"`
	FatG        *float64 `json:"fatG,omitempty" nullable:"true" minimum:"0" maximum:"1000"`
	FiberG      *float64 `json:"fiberG,omitempty" nullable:"true" minimum:"0" maximum:"1000"`
}

// SupplementIntake records one time a supplement was taken. Dose and nutrition are as they
// were at that time.
type SupplementIntake struct {
	ID           uuid.UUID `json:"id"`
	SupplementID uuid.UUID `json:"supplementId"`
	TakenAt      time.Time `json:"takenAt"`
	Category     string    `json:"category"`
	DisplayName  string    `json:"displayName"`
	DoseAmount   float64   `json:"doseAmount"`
	DoseUnit     string    `json:"doseUnit" enum:"g,mg,ml,scoop,tablet,capsule"`
	Kcal         *int32    `json:"kcal" nullable:"true"`
	ProteinG     *float64  `json:"proteinG" nullable:"true"`
	CarbsG       *float64  `json:"carbsG" nullable:"true"`
	FatG         *float64  `json:"fatG" nullable:"true"`
	FiberG       *float64  `json:"fiberG" nullable:"true"`
}

type SupplementIDParam struct {
	ID string `path:"id" format:"uuid" doc:"Supplement ID"`
}

type IntakeIDParam struct {
	ID string `path:"id" format:"uuid" doc:"Intake ID"`
}

type CatalogOutput struct {
	Body struct {
		Categories []SupplementCategory `json:"categories"`
	}
}

type ListSupplementsOutput struct {
	Body struct {
		Supplements []Supplement `json:"supplements"`
	}
}

type SupplementOutput struct{ Body Supplement }

type CreateSupplementInput struct{ Body SupplementInput }

type UpdateSupplementInput struct {
	SupplementIDParam
	Body SupplementInput
}

type ListIntakesInput struct {
	From time.Time `query:"from" required:"true" doc:"Start of range, inclusive (RFC 3339)"`
	To   time.Time `query:"to" required:"true" doc:"End of range, exclusive (RFC 3339). Max 62 days after from."`
}

type ListIntakesOutput struct {
	Body struct {
		Intakes []SupplementIntake `json:"intakes"`
	}
}

type CreateIntakeInput struct {
	Body struct {
		SupplementID string    `json:"supplementId" format:"uuid"`
		TakenAt      time.Time `json:"takenAt" doc:"When it was taken (RFC 3339)"`
	}
}

type IntakeOutput struct{ Body SupplementIntake }

// ---- Routes ----

func (s *Server) registerSupplements(api huma.API) {
	tags := []string{"Supplements"}

	huma.Register(api, huma.Operation{
		OperationID: "getSupplementCatalog",
		Method:      http.MethodGet,
		Path:        "/supplement-catalog",
		Summary:     "Supplement types and suggested brands",
		Tags:        tags,
	}, s.getSupplementCatalog)

	huma.Register(api, huma.Operation{
		OperationID: "listSupplements",
		Method:      http.MethodGet,
		Path:        "/supplements",
		Summary:     "List my supplements",
		Tags:        tags,
	}, s.listSupplements)

	huma.Register(api, huma.Operation{
		OperationID:   "createSupplement",
		Method:        http.MethodPost,
		Path:          "/supplements",
		Summary:       "Add a supplement to my stack",
		Tags:          tags,
		DefaultStatus: http.StatusCreated,
	}, s.createSupplement)

	huma.Register(api, huma.Operation{
		OperationID: "getSupplement",
		Method:      http.MethodGet,
		Path:        "/supplements/{id}",
		Summary:     "Get a supplement",
		Tags:        tags,
	}, s.getSupplement)

	huma.Register(api, huma.Operation{
		OperationID: "updateSupplement",
		Method:      http.MethodPut,
		Path:        "/supplements/{id}",
		Summary:     "Replace a supplement",
		Description: "Past intakes keep the dose and nutrition they were taken with.",
		Tags:        tags,
	}, s.updateSupplement)

	huma.Register(api, huma.Operation{
		OperationID:   "deleteSupplement",
		Method:        http.MethodDelete,
		Path:          "/supplements/{id}",
		Summary:       "Remove a supplement from my stack",
		Description:   "Past intakes stay in history.",
		Tags:          tags,
		DefaultStatus: http.StatusNoContent,
	}, s.deleteSupplement)

	huma.Register(api, huma.Operation{
		OperationID: "listSupplementIntakes",
		Method:      http.MethodGet,
		Path:        "/supplement-intakes",
		Summary:     "List supplement intakes in a time range",
		Tags:        tags,
	}, s.listIntakes)

	huma.Register(api, huma.Operation{
		OperationID:   "createSupplementIntake",
		Method:        http.MethodPost,
		Path:          "/supplement-intakes",
		Summary:       "Mark a supplement as taken",
		Tags:          tags,
		DefaultStatus: http.StatusCreated,
	}, s.createIntake)

	huma.Register(api, huma.Operation{
		OperationID:   "deleteSupplementIntake",
		Method:        http.MethodDelete,
		Path:          "/supplement-intakes/{id}",
		Summary:       "Undo a supplement intake",
		Tags:          tags,
		DefaultStatus: http.StatusNoContent,
	}, s.deleteIntake)
}

// ---- Catalog ----

func (s *Server) getSupplementCatalog(ctx context.Context, _ *struct{}) (*CatalogOutput, error) {
	cats, err := s.q.ListSupplementCategories(ctx)
	if err != nil {
		return nil, err
	}
	brands, err := s.q.ListSupplementBrands(ctx)
	if err != nil {
		return nil, err
	}
	byCat := map[string][]string{}
	for _, b := range brands {
		byCat[b.CategorySlug] = append(byCat[b.CategorySlug], b.Name)
	}
	out := &CatalogOutput{}
	out.Body.Categories = make([]SupplementCategory, len(cats))
	for i, c := range cats {
		list := byCat[c.Slug]
		if list == nil {
			list = []string{}
		}
		out.Body.Categories[i] = SupplementCategory{c.Slug, c.Name, c.DefaultUnit, c.DefaultDose, list}
	}
	return out, nil
}

// ---- Stack ----

func (s *Server) listSupplements(ctx context.Context, _ *struct{}) (*ListSupplementsOutput, error) {
	rows, err := s.q.ListUserSupplements(ctx, s.userID(ctx))
	if err != nil {
		return nil, err
	}
	out := &ListSupplementsOutput{}
	out.Body.Supplements = make([]Supplement, len(rows))
	for i, r := range rows {
		out.Body.Supplements[i] = toSupplement(r)
	}
	return out, nil
}

func (s *Server) getSupplement(ctx context.Context, in *SupplementIDParam) (*SupplementOutput, error) {
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return nil, supplementNotFound()
	}
	return s.loadSupplement(ctx, id)
}

func (s *Server) createSupplement(ctx context.Context, in *CreateSupplementInput) (*SupplementOutput, error) {
	b := normalizeSupplementInput(in.Body)
	if err := s.checkCategory(ctx, b.Category); err != nil {
		return nil, err
	}
	id, err := s.q.CreateUserSupplement(ctx, dbgen.CreateUserSupplementParams{
		UserID:       s.userID(ctx),
		CategorySlug: b.Category,
		Brand:        b.Brand,
		ProductName:  b.ProductName,
		DoseAmount:   b.DoseAmount,
		DoseUnit:     b.DoseUnit,
		Kcal:         b.Kcal,
		ProteinG:     b.ProteinG,
		CarbsG:       b.CarbsG,
		FatG:         b.FatG,
		FiberG:       b.FiberG,
	})
	if err != nil {
		return nil, err
	}
	return s.loadSupplement(ctx, id)
}

func (s *Server) updateSupplement(ctx context.Context, in *UpdateSupplementInput) (*SupplementOutput, error) {
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return nil, supplementNotFound()
	}
	b := normalizeSupplementInput(in.Body)
	if err := s.checkCategory(ctx, b.Category); err != nil {
		return nil, err
	}
	userID := s.userID(ctx)
	var n int64
	err = s.inTx(ctx, func(q *dbgen.Queries) error {
		var err error
		n, err = q.UpdateUserSupplement(ctx, dbgen.UpdateUserSupplementParams{
			ID:           id,
			UserID:       userID,
			CategorySlug: b.Category,
			Brand:        b.Brand,
			ProductName:  b.ProductName,
			DoseAmount:   b.DoseAmount,
			DoseUnit:     b.DoseUnit,
			Kcal:         b.Kcal,
			ProteinG:     b.ProteinG,
			CarbsG:       b.CarbsG,
			FatG:         b.FatG,
			FiberG:       b.FiberG,
		})
		if err != nil || n == 0 {
			return err
		}
		// Adding nutrition later also counts it for check-offs that were saved without any.
		_, err = q.BackfillIntakeNutrition(ctx, dbgen.BackfillIntakeNutritionParams{
			SupplementID: id,
			UserID:       userID,
		})
		return err
	})
	if err != nil {
		return nil, err
	}
	if n == 0 {
		return nil, supplementNotFound()
	}
	return s.loadSupplement(ctx, id)
}

func (s *Server) deleteSupplement(ctx context.Context, in *SupplementIDParam) (*struct{}, error) {
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return nil, supplementNotFound()
	}
	n, err := s.q.ArchiveUserSupplement(ctx, dbgen.ArchiveUserSupplementParams{ID: id, UserID: s.userID(ctx)})
	if err != nil {
		return nil, err
	}
	if n == 0 {
		return nil, supplementNotFound()
	}
	return nil, nil
}

func (s *Server) loadSupplement(ctx context.Context, id uuid.UUID) (*SupplementOutput, error) {
	row, err := s.q.GetUserSupplement(ctx, dbgen.GetUserSupplementParams{ID: id, UserID: s.userID(ctx)})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, supplementNotFound()
	}
	if err != nil {
		return nil, err
	}
	return &SupplementOutput{Body: toSupplement(dbgen.ListUserSupplementsRow(row))}, nil
}

func (s *Server) checkCategory(ctx context.Context, slug string) error {
	ok, err := s.q.CategoryExists(ctx, slug)
	if err != nil {
		return err
	}
	if !ok {
		return huma.Error422UnprocessableEntity("unknown supplement category", &huma.ErrorDetail{
			Location: "body.category",
			Message:  "must be a slug from GET /supplement-catalog",
			Value:    slug,
		})
	}
	return nil
}

// ---- Intakes ----

func (s *Server) listIntakes(ctx context.Context, in *ListIntakesInput) (*ListIntakesOutput, error) {
	if !in.To.After(in.From) {
		return nil, huma.Error422UnprocessableEntity("'to' must be after 'from'")
	}
	if in.To.Sub(in.From) > maxListRange {
		return nil, huma.Error422UnprocessableEntity("range must be 62 days or less")
	}
	rows, err := s.q.ListSupplementIntakes(ctx, dbgen.ListSupplementIntakesParams{
		UserID:   s.userID(ctx),
		FromTime: in.From,
		ToTime:   in.To,
	})
	if err != nil {
		return nil, err
	}
	out := &ListIntakesOutput{}
	out.Body.Intakes = make([]SupplementIntake, len(rows))
	for i, r := range rows {
		out.Body.Intakes[i] = toIntake(r)
	}
	return out, nil
}

func (s *Server) createIntake(ctx context.Context, in *CreateIntakeInput) (*IntakeOutput, error) {
	supplementID, err := uuid.Parse(in.Body.SupplementID)
	if err != nil {
		return nil, supplementNotFound()
	}
	id, err := s.q.CreateSupplementIntake(ctx, dbgen.CreateSupplementIntakeParams{
		TakenAt:      in.Body.TakenAt,
		SupplementID: supplementID,
		UserID:       s.userID(ctx),
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, supplementNotFound()
	}
	if err != nil {
		return nil, err
	}
	row, err := s.q.GetSupplementIntake(ctx, dbgen.GetSupplementIntakeParams{ID: id, UserID: s.userID(ctx)})
	if err != nil {
		return nil, err
	}
	return &IntakeOutput{Body: toIntake(dbgen.ListSupplementIntakesRow(row))}, nil
}

func (s *Server) deleteIntake(ctx context.Context, in *IntakeIDParam) (*struct{}, error) {
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return nil, intakeNotFound()
	}
	n, err := s.q.DeleteSupplementIntake(ctx, dbgen.DeleteSupplementIntakeParams{ID: id, UserID: s.userID(ctx)})
	if err != nil {
		return nil, err
	}
	if n == 0 {
		return nil, intakeNotFound()
	}
	return nil, nil
}

// ---- Helpers ----

func supplementNotFound() error { return huma.Error404NotFound("supplement not found") }
func intakeNotFound() error     { return huma.Error404NotFound("intake not found") }

// normalizeSupplementInput trims text and treats a blank product name as none.
func normalizeSupplementInput(in SupplementInput) SupplementInput {
	in.Brand = strings.TrimSpace(in.Brand)
	if in.ProductName != nil {
		p := strings.TrimSpace(*in.ProductName)
		if p == "" {
			in.ProductName = nil
		} else {
			in.ProductName = &p
		}
	}
	return in
}

func displayName(brand string, product *string, categoryName string) string {
	if product != nil && *product != "" {
		return brand + " " + *product
	}
	return brand + " " + categoryName
}

func toSupplement(r dbgen.ListUserSupplementsRow) Supplement {
	return Supplement{
		ID:           r.ID,
		Category:     r.CategorySlug,
		CategoryName: r.CategoryName,
		Brand:        r.Brand,
		ProductName:  r.ProductName,
		DisplayName:  displayName(r.Brand, r.ProductName, r.CategoryName),
		DoseAmount:   r.DoseAmount,
		DoseUnit:     r.DoseUnit,
		Kcal:         r.Kcal,
		ProteinG:     r.ProteinG,
		CarbsG:       r.CarbsG,
		FatG:         r.FatG,
		FiberG:       r.FiberG,
		CreatedAt:    r.CreatedAt.UTC(),
		UpdatedAt:    r.UpdatedAt.UTC(),
	}
}

func toIntake(r dbgen.ListSupplementIntakesRow) SupplementIntake {
	return SupplementIntake{
		ID:           r.ID,
		SupplementID: r.SupplementID,
		TakenAt:      r.TakenAt.UTC(),
		Category:     r.CategorySlug,
		DisplayName:  displayName(r.Brand, r.ProductName, r.CategoryName),
		DoseAmount:   r.DoseAmount,
		DoseUnit:     r.DoseUnit,
		Kcal:         r.Kcal,
		ProteinG:     r.ProteinG,
		CarbsG:       r.CarbsG,
		FatG:         r.FatG,
		FiberG:       r.FiberG,
	}
}
