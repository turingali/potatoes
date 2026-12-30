package api

import (
	"bytes"
	"context"
	"image"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"
)

// FoodChecker says which of these JPEGs show food, in the same order.
type FoodChecker interface {
	CheckFood(ctx context.Context, jpegs [][]byte) ([]bool, error)
}

const (
	maxCutoutsPerCheck = 12
	maxCutoutBytes     = 200 << 10
	maxCutoutEdge      = 512
	// Each cut-out costs money, so there's a daily limit for one person and for everyone together.
	maxCutoutsPerPerson = 1000
	maxCutoutsInTotal   = 10000
)

type CheckFoodInput struct {
	Body struct {
		Cutouts [][]byte `json:"cutouts" minItems:"1" maxItems:"12" doc:"Small JPEGs of what was cut out of gallery photos. They're checked and not kept."`
	}
}

type CheckFoodOutput struct {
	Body struct {
		Food []bool `json:"food" doc:"Whether each cut-out shows food, in the order sent."`
	}
}

func (s *Server) registerFoodCheck(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID:  "check-food",
		Method:       http.MethodPost,
		Path:         "/food-check",
		Summary:      "Ask AI which cut-outs show food",
		Tags:         []string{"Food wall"},
		MaxBodyBytes: maxCutoutsPerCheck*maxCutoutBytes*4/3 + 64<<10,
	}, s.checkFood)
}

func (s *Server) checkFood(ctx context.Context, in *CheckFoodInput) (*CheckFoodOutput, error) {
	if s.foodChecker == nil {
		return nil, huma.Error503ServiceUnavailable("The AI food check isn't set up on this server yet.")
	}
	for _, cutout := range in.Body.Cutouts {
		size, format, err := image.DecodeConfig(bytes.NewReader(cutout))
		if err != nil || format != "jpeg" || len(cutout) > maxCutoutBytes || max(size.Width, size.Height) > maxCutoutEdge {
			return nil, huma.Error422UnprocessableEntity("Cut-outs have to be small JPEGs.")
		}
	}
	if !s.foodChecks.take(s.userID(ctx), len(in.Body.Cutouts), time.Now()) {
		return nil, huma.Error429TooManyRequests("That's all the AI food checks for today. Try again tomorrow.")
	}
	ctx, cancel := context.WithTimeout(ctx, 50*time.Second)
	defer cancel()
	food, err := s.foodChecker.CheckFood(ctx, in.Body.Cutouts)
	if err != nil {
		slog.Error("food check", "cutouts", len(in.Body.Cutouts), "err", err)
		return nil, huma.Error503ServiceUnavailable("The AI couldn't check your food right now. Try again in a moment.")
	}
	out := &CheckFoodOutput{}
	out.Body.Food = food
	return out, nil
}

// foodCheckCounter counts today's checked cut-outs. It starts over when the server restarts.
type foodCheckCounter struct {
	mu     sync.Mutex
	day    string
	total  int
	person map[uuid.UUID]int
}

func (c *foodCheckCounter) take(user uuid.UUID, n int, now time.Time) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if day := now.UTC().Format(time.DateOnly); day != c.day {
		c.day, c.total, c.person = day, 0, map[uuid.UUID]int{}
	}
	if c.total+n > maxCutoutsInTotal || c.person[user]+n > maxCutoutsPerPerson {
		return false
	}
	c.total += n
	c.person[user] += n
	return true
}
