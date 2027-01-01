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

	"potatoes/backend/internal/foodcheck"
)

// FoodChecker says what each of these JPEGs shows, in the same order.
type FoodChecker interface {
	CheckFood(ctx context.Context, jpegs [][]byte, wholePhoto bool) ([]foodcheck.Answer, error)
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
		Cutouts    [][]byte `json:"cutouts" minItems:"1" maxItems:"12" doc:"JPEGs up to 512 pixels per side and 200 KiB each. They're checked and not kept."`
		WholePhoto bool     `json:"wholePhoto,omitempty" doc:"Set to true when all the JPEGs are uncropped photos rather than foreground cut-outs."`
	}
}

type CheckFoodOutput struct {
	Body struct {
		// Installs before 0.1.49 only know this one, so a person never counts as food in it.
		Food       []bool `json:"food" doc:"Whether each picture shows food and nobody in it, in the order sent."`
		WithPerson []bool `json:"withPerson" doc:"Whether each picture shows food together with a person."`
		SameAs     []int  `json:"sameAs" doc:"The place, from 0, of the first picture that shows the same food. Its own when there's none before it."`
	}
}

func (s *Server) registerFoodCheck(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID:  "check-food",
		Method:       http.MethodPost,
		Path:         "/food-check",
		Summary:      "Ask AI which cut-outs or whole photos show food",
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
	if err := s.allowLook(ctx); err != nil {
		return nil, err
	}
	if !s.foodChecks.take(s.userID(ctx), len(in.Body.Cutouts), time.Now()) {
		return nil, huma.Error429TooManyRequests("That's all the AI food checks for today. Try again tomorrow.")
	}
	ctx, cancel := context.WithTimeout(ctx, 50*time.Second)
	defer cancel()
	answers, err := s.foodChecker.CheckFood(ctx, in.Body.Cutouts, in.Body.WholePhoto)
	if err != nil {
		slog.Error("food check", "cutouts", len(in.Body.Cutouts), "err", err)
		return nil, huma.Error503ServiceUnavailable("The AI couldn't check your food right now. Try again in a moment.")
	}
	// Counted only now, so a look that got no answers doesn't use up the month.
	if err := s.q.CountFoodWallLook(ctx, s.userID(ctx)); err != nil {
		return nil, err
	}
	out := &CheckFoodOutput{}
	for _, a := range answers {
		out.Body.Food = append(out.Body.Food, a.Food && !a.Person)
		out.Body.WithPerson = append(out.Body.WithPerson, a.Food && a.Person)
		out.Body.SameAs = append(out.Body.SameAs, a.SameAs)
	}
	return out, nil
}

// allowLook refuses more looks for food than fit in a month. Admins can try it as often as they like.
func (s *Server) allowLook(ctx context.Context) error {
	me, err := s.q.GetUserByID(ctx, s.userID(ctx))
	if err != nil || s.isAdmin(me) {
		return err
	}
	over, err := s.q.FoodWallLooksOver(ctx, me.ID)
	if over {
		return huma.Error403Forbidden("You’ve made this month’s food wall. You can look for food again next month.")
	}
	return err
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
