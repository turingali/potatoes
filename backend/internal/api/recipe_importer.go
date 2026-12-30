package api

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"potatoes/backend/internal/db/dbgen"
)

// The importer turns a reel into a recipe in two steps:
// (A recipe someone wrote skips the first step.)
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
	Ingredients []DraftIngredient
	Steps       []string
	// Index into ReelMedia.Frames of the best picture of the dish; -1 if none fits.
	CoverFrame int
}

// DraftIngredient's amount was either given, or guessed because it wasn't.
type DraftIngredient struct {
	RecipeIngredientInput
	Guessed bool
}

type RecipeDrafter interface {
	Draft(ctx context.Context, m *ReelMedia) (*RecipeDraft, error)
	// DraftText reads a recipe someone typed or pasted.
	DraftText(ctx context.Context, text string) (*RecipeDraft, error)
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
// The returned wait blocks until the workers have put back what they were doing.
func (s *Server) RunRecipeImporter(ctx context.Context) (wait func()) {
	var workers sync.WaitGroup
	if s.importsReady() != nil {
		return workers.Wait
	}
	for range importWorkers {
		workers.Go(func() {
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
		})
	}
	return workers.Wait
}

// ProcessNextRecipe claims and runs one job. It reports whether there was one.
func (s *Server) ProcessNextRecipe(ctx context.Context) (bool, error) {
	if err := s.inTx(ctx, func(q *dbgen.Queries) error {
		stale, err := q.FailStaleRecipeJobs(ctx)
		if err != nil || len(stale) == 0 {
			return err
		}
		slog.Warn("recipe imports gave up after retries", "count", len(stale))
		return q.GiveImportsBack(ctx, stale)
	}); err != nil {
		return false, err
	}
	// Finishes even while shutting down: a claim we never heard back about would hold the job for 10 minutes.
	claimCtx, claimed := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	job, err := s.q.ClaimRecipeJob(claimCtx)
	claimed()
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
		return true, s.failImport(bg, job.ID, failure)
	case err != nil && ctx.Err() != nil:
		slog.Info("recipe import put back for the next server", "id", job.ID)
		return true, s.q.PutBackRecipeJob(bg, job.ID)
	case err != nil:
		if job.Attempts >= maxImportAttempt {
			_ = s.failImport(bg, job.ID, "error")
		} else {
			_ = s.q.ReleaseRecipeJob(bg, job.ID)
		}
		return true, fmt.Errorf("recipe %s attempt %d: %w", job.ID, job.Attempts, err)
	default:
		slog.Info("recipe imported", "id", job.ID, "took", time.Since(start).Round(time.Millisecond))
		return true, nil
	}
}

// failImport ends a job without a recipe, so it doesn't count toward the month's imports.
func (s *Server) failImport(ctx context.Context, id uuid.UUID, failure string) error {
	return s.inTx(ctx, func(q *dbgen.Queries) error {
		if err := q.FailRecipeJob(ctx, dbgen.FailRecipeJobParams{ID: id, Failure: &failure}); err != nil {
			return err
		}
		return q.GiveImportsBack(ctx, []uuid.UUID{id})
	})
}

// runImportJob runs one job. A non-empty failure is final (no retry); an error is retried.
func (s *Server) runImportJob(ctx context.Context, job dbgen.Recipe) (failure string, err error) {
	if job.SourceText != nil {
		return s.runWrittenJob(ctx, job)
	}
	src, ok, err := s.importSource(ctx, job)
	if err != nil {
		return "", err
	}
	if !ok {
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

	oldKeys, err := s.saveImport(ctx, job.ID, media, clean, frames, keys)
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

// importSource is what to download for a job: the uploaded video, or the reel link. False if it has neither.
func (s *Server) importSource(ctx context.Context, job dbgen.Recipe) (MediaSource, bool, error) {
	switch {
	case job.UploadKey != nil:
		link, err := s.photos.SignedURL(ctx, *job.UploadKey, 30*time.Minute)
		return MediaSource{VideoURL: link}, true, err
	case job.SourceUrl != nil:
		return MediaSource{ReelURL: *job.SourceUrl}, true, nil
	default:
		return MediaSource{}, false, nil
	}
}

// saveImport writes the finished recipe in one transaction, replacing anything from an earlier
// attempt. It returns the storage keys of the replaced images, which can now be deleted.
func (s *Server) saveImport(ctx context.Context, recipeID uuid.UUID, media *ReelMedia, draft *RecipeDraft, frames []Frame, keys []string) (oldKeys []string, err error) {
	err = s.inTx(ctx, func(q *dbgen.Queries) error {
		if err := q.DeleteRecipeIngredients(ctx, recipeID); err != nil {
			return err
		}
		var err error
		if oldKeys, err = q.DeleteRecipeImages(ctx, recipeID); err != nil {
			return err
		}
		if _, err := q.InsertRecipeIngredients(ctx, draftRows(recipeID, draft.Ingredients)); err != nil {
			return err
		}
		imgs := make([]dbgen.InsertRecipeImagesParams, len(keys))
		for i, k := range keys {
			imgs[i] = dbgen.InsertRecipeImagesParams{
				RecipeID: recipeID, Position: int32(i), StorageKey: k,
				Width: int32(frames[i].Width), Height: int32(frames[i].Height),
			}
		}
		if _, err := q.InsertRecipeImages(ctx, imgs); err != nil {
			return err
		}
		cover := draft.CoverFrame
		if cover < 0 || cover >= len(keys) {
			cover = len(keys) - 1 // the last still usually shows the finished dish
		}
		return q.FinishRecipeJob(ctx, dbgen.FinishRecipeJobParams{
			ID: recipeID, Title: draft.Title, Servings: draft.Servings, Steps: draft.Steps,
			Caption: clip(media.Caption), Transcript: clip(media.Transcript),
			SourceAuthor: nonEmpty(media.Author), CoverPosition: int32(cover),
		})
	})
	return oldKeys, err
}

func draftRows(recipeID uuid.UUID, drafted []DraftIngredient) []dbgen.InsertRecipeIngredientsParams {
	items := make([]RecipeIngredientInput, len(drafted))
	for i, d := range drafted {
		items[i] = d.RecipeIngredientInput
	}
	rows := ingredientRows(recipeID, items)
	for i, d := range drafted {
		rows[i].Guessed = d.Guessed && !d.ToTaste
	}
	return rows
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
