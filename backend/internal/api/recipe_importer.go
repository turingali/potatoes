package api

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"potatoes/backend/internal/db/dbgen"
)

// The importer turns a reel into a recipe in two steps:
//  1. MediaExtractor (the media service): download the reel, transcribe it, pick stills.
//  2. RecipeDrafter (Claude): read the transcript, caption and stills; write the recipe.
// Jobs live in the recipes table (status "processing"), so they survive restarts.

// MediaSource is what to process: a reel link, or a signed link to an uploaded video.
type MediaSource struct {
	ReelURL  string
	VideoURL string
}

type Frame struct {
	JPEG          []byte
	Width, Height int
}

// ReelMedia is everything the media service got out of a reel.
type ReelMedia struct {
	Caption     string
	Author      string
	Transcript  string
	Language    string
	DurationSec float64
	Frames      []Frame // in time order
}

var (
	// ErrReelUnavailable: the link couldn't be downloaded (private, deleted, or blocked).
	ErrReelUnavailable = errors.New("reel unavailable")
	// ErrReelTooLong: over the length limit.
	ErrReelTooLong = errors.New("reel too long")
)

type MediaExtractor interface {
	Extract(ctx context.Context, src MediaSource) (*ReelMedia, error)
}

// RecipeDraft is the drafter's recipe, before validation. Nutrition is for the whole recipe.
type RecipeDraft struct {
	IsRecipe    bool
	Title       string
	Servings    float64
	Ingredients []ItemInput
	Steps       []string
	// Index into ReelMedia.Frames of the best picture of the dish; -1 if none fits.
	CoverFrame int
}

type RecipeDrafter interface {
	Draft(ctx context.Context, m *ReelMedia) (*RecipeDraft, error)
}

const (
	importWorkers    = 2
	importJobTimeout = 8 * time.Minute // under the 10-minute claim in ClaimRecipeJob
	importIdlePoll   = 30 * time.Second
	maxImportAttempt = 3
	maxStoredText    = 20000 // characters of caption / transcript kept
	maxRecipeFrames  = 6
)

// wakeImporter nudges an idle worker so a new job starts at once instead of at the next poll.
func (s *Server) wakeImporter() {
	select {
	case s.importWake <- struct{}{}:
	default:
	}
}

// RunRecipeImporter processes import jobs until ctx ends. A no-op when importing isn't set up.
func (s *Server) RunRecipeImporter(ctx context.Context) {
	if s.importsReady() != nil {
		return
	}
	for range importWorkers {
		go func() {
			for ctx.Err() == nil {
				worked, err := s.ProcessNextRecipe(ctx)
				if err != nil && ctx.Err() == nil {
					slog.Error("recipe import", "err", err)
				}
				if worked {
					continue
				}
				select {
				case <-ctx.Done():
				case <-s.importWake:
				case <-time.After(importIdlePoll):
				}
			}
		}()
	}
}

// ProcessNextRecipe claims and runs one job. It reports whether there was one.
func (s *Server) ProcessNextRecipe(ctx context.Context) (bool, error) {
	if stale, err := s.q.FailStaleRecipeJobs(ctx); err != nil {
		return false, err
	} else if len(stale) > 0 {
		slog.Warn("recipe imports gave up after retries", "count", len(stale))
	}
	job, err := s.q.ClaimRecipeJob(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}

	start := time.Now()
	jobCtx, cancel := context.WithTimeout(ctx, importJobTimeout)
	failure, err := s.runImportJob(jobCtx, job)
	cancel()

	// Bookkeeping uses a fresh context so a shutdown mid-job still records the outcome.
	bg, done := context.WithTimeout(context.Background(), 10*time.Second)
	defer done()
	switch {
	case failure != "":
		slog.Info("recipe import failed", "id", job.ID, "failure", failure, "took", time.Since(start).Round(time.Millisecond))
		return true, s.q.FailRecipeJob(bg, dbgen.FailRecipeJobParams{ID: job.ID, Failure: &failure})
	case err != nil:
		if job.Attempts >= maxImportAttempt {
			f := "error"
			_ = s.q.FailRecipeJob(bg, dbgen.FailRecipeJobParams{ID: job.ID, Failure: &f})
		} else {
			_ = s.q.ReleaseRecipeJob(bg, job.ID)
		}
		return true, fmt.Errorf("recipe %s attempt %d: %w", job.ID, job.Attempts, err)
	default:
		slog.Info("recipe imported", "id", job.ID, "took", time.Since(start).Round(time.Millisecond))
		return true, nil
	}
}

// runImportJob runs one job. A non-empty failure is final (no retry); an error is retried.
func (s *Server) runImportJob(ctx context.Context, job dbgen.Recipe) (failure string, err error) {
	var src MediaSource
	switch {
	case job.UploadKey != nil:
		if src.VideoURL, err = s.photos.SignedURL(ctx, *job.UploadKey, 30*time.Minute); err != nil {
			return "", err
		}
	case job.SourceUrl != nil:
		src.ReelURL = *job.SourceUrl
	default:
		return "error", nil
	}

	media, err := s.media.Extract(ctx, src)
	switch {
	case errors.Is(err, ErrReelUnavailable):
		return "fetch_failed", nil
	case errors.Is(err, ErrReelTooLong):
		return "too_long", nil
	case err != nil:
		return "", fmt.Errorf("media: %w", err)
	}
	if strings.TrimSpace(media.Transcript) == "" && strings.TrimSpace(media.Caption) == "" && len(media.Frames) == 0 {
		return "no_speech", nil
	}

	draft, err := s.drafter.Draft(ctx, media)
	if err != nil {
		return "", fmt.Errorf("draft: %w", err)
	}
	clean := cleanDraft(draft, len(media.Frames))
	if clean == nil {
		return "not_recipe", nil
	}

	frames := media.Frames
	if len(frames) > maxRecipeFrames {
		frames = frames[:maxRecipeFrames]
	}
	keys, err := s.storeFrames(ctx, job.ID, frames)
	if err != nil {
		return "", err
	}

	var oldKeys []string
	err = s.inTx(ctx, func(q *dbgen.Queries) error {
		if err := q.DeleteRecipeIngredients(ctx, job.ID); err != nil {
			return err
		}
		var err error
		if oldKeys, err = q.DeleteRecipeImages(ctx, job.ID); err != nil {
			return err
		}
		if _, err := q.InsertRecipeIngredients(ctx, ingredientRows(job.ID, clean.Ingredients)); err != nil {
			return err
		}
		imgs := make([]dbgen.InsertRecipeImagesParams, len(keys))
		for i, k := range keys {
			imgs[i] = dbgen.InsertRecipeImagesParams{
				RecipeID: job.ID, Position: int32(i), StorageKey: k,
				Width: int32(frames[i].Width), Height: int32(frames[i].Height),
			}
		}
		if _, err := q.InsertRecipeImages(ctx, imgs); err != nil {
			return err
		}
		cover := clean.CoverFrame
		if cover < 0 || cover >= len(keys) {
			cover = len(keys) - 1 // the last still usually shows the finished dish
		}
		return q.FinishRecipeJob(ctx, dbgen.FinishRecipeJobParams{
			ID: job.ID, Title: clean.Title, Servings: clean.Servings, Steps: clean.Steps,
			Caption: clip(media.Caption), Transcript: clip(media.Transcript),
			SourceAuthor: nonEmpty(media.Author), CoverPosition: int32(cover),
		})
	})
	if err != nil {
		s.deletePhotoFiles(keys)
		return "", err
	}
	if job.UploadKey != nil {
		oldKeys = append(oldKeys, *job.UploadKey) // the video isn't kept
	}
	s.deletePhotoFiles(oldKeys)
	return "", nil
}

// storeFrames uploads the stills in parallel. On any failure, the ones already stored are removed.
func (s *Server) storeFrames(ctx context.Context, recipeID uuid.UUID, frames []Frame) ([]string, error) {
	keys := make([]string, len(frames))
	errs := make([]error, len(frames))
	var wg sync.WaitGroup
	for i, f := range frames {
		keys[i] = fmt.Sprintf("recipes/%s/%s.jpg", recipeID, uuid.NewString())
		wg.Go(func() { errs[i] = s.photos.Put(ctx, keys[i], f.JPEG, "image/jpeg") })
	}
	wg.Wait()
	if err := errors.Join(errs...); err != nil {
		s.deletePhotoFiles(keys)
		return nil, fmt.Errorf("store stills: %w", err)
	}
	return keys, nil
}

var itemUnits = map[string]bool{"g": true, "ml": true, "cup": true, "tbsp": true, "tsp": true, "scoop": true, "piece": true, "serving": true}

// cleanDraft never trusts the model's output: it keeps only valid ingredients and steps and
// clamps every number to what the API accepts. Nil means there's no usable recipe.
func cleanDraft(d *RecipeDraft, frames int) *RecipeDraft {
	if d == nil || !d.IsRecipe {
		return nil
	}
	out := &RecipeDraft{IsRecipe: true, CoverFrame: d.CoverFrame}
	if frames == 0 {
		out.CoverFrame = -1
	}
	out.Title = truncateRunes(strings.TrimSpace(d.Title), 200)
	if out.Title == "" {
		out.Title = "Imported recipe"
	}
	out.Servings = d.Servings
	if !(out.Servings > 0) || math.IsInf(out.Servings, 0) {
		out.Servings = 1
	}
	out.Servings = math.Min(math.Round(out.Servings*2)/2, 100) // halves, like the app's stepper
	if out.Servings == 0 {
		out.Servings = 0.5
	}

	for _, it := range d.Ingredients {
		if len(out.Ingredients) == 50 {
			break
		}
		it.Name = truncateRunes(strings.TrimSpace(it.Name), 200)
		if it.Name == "" || !(it.Amount > 0) || math.IsInf(it.Amount, 0) {
			continue
		}
		if !itemUnits[it.Unit] {
			it.Unit = "serving"
		}
		it.Amount = math.Round(it.Amount*100) / 100
		if it.Kcal != nil {
			k := min(max(*it.Kcal, 0), 10000)
			it.Kcal = &k
		}
		it.ProteinG, it.CarbsG, it.FatG, it.FiberG = clampGrams(it.ProteinG), clampGrams(it.CarbsG), clampGrams(it.FatG), clampGrams(it.FiberG)
		out.Ingredients = append(out.Ingredients, it)
	}
	if len(out.Ingredients) == 0 {
		return nil
	}
	for _, st := range d.Steps {
		if st = truncateRunes(strings.TrimSpace(st), maxRecipeStepLen); st != "" && len(out.Steps) < maxRecipeSteps {
			out.Steps = append(out.Steps, st)
		}
	}
	if out.Steps == nil {
		out.Steps = []string{}
	}
	return out
}

func clampGrams(v *float64) *float64 {
	if v == nil || math.IsNaN(*v) {
		return nil
	}
	g := math.Round(min(max(*v, 0), 1000)*10) / 10
	return &g
}

func truncateRunes(s string, n int) string {
	if len(s) <= n { // bytes ≥ runes, so this is the common fast path
		return s
	}
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n])
}

func clip(s string) *string {
	s = truncateRunes(strings.TrimSpace(s), maxStoredText)
	return nonEmpty(s)
}

func nonEmpty(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}
