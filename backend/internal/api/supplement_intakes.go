package api

import (
	"context"
	"errors"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"potatoes/backend/internal/db/dbgen"
)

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

type IntakeIDParam struct {
	ID string `path:"id" format:"uuid" doc:"Intake ID"`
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

func intakeNotFound() error { return huma.Error404NotFound("intake not found") }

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
