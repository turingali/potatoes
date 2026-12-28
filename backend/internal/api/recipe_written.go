package api

import (
	"bytes"
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	"io"
	"log/slog"
	"net/http"
	"strings"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"golang.org/x/image/draw"

	"potatoes/backend/internal/db/dbgen"
)

// Recipes people write themselves: typed or pasted text that the drafter turns into a recipe,
// a photo of their own, and a web page they can share. Recipes made from someone else's video
// can't be given a photo or shared.

type WriteRecipeInput struct {
	Body RecipeText
}

type RecipeText struct {
	Text string `json:"text" minLength:"1" maxLength:"10000" doc:"The recipe in the person's own words"`
}

type RewriteRecipeInput struct {
	RecipeIDParam
	Body RecipeText
}

type RecipePhotoUpload struct {
	RecipeIDParam
	RawBody huma.MultipartFormFiles[struct {
		Photo huma.FormFile `form:"photo" contentType:"image/jpeg,image/png,image/webp,application/octet-stream" required:"true"`
	}]
}

type ShareRecipeInput struct {
	RecipeIDParam
	Body struct {
		Shared bool `json:"shared" doc:"true lets anyone with the link see the recipe; false turns the link off"`
	}
}

func (s *Server) registerWrittenRecipes(api huma.API) {
	tags := []string{"Recipes"}

	huma.Register(api, huma.Operation{
		OperationID: "writeRecipe", Method: http.MethodPost, Path: "/recipes/write",
		Summary:     "Make a recipe from the person's own words",
		Description: "Returns right away with status \"processing\"; poll GET /recipes/{id}.",
		Tags:        tags, DefaultStatus: http.StatusAccepted,
	}, s.writeRecipe)

	huma.Register(api, huma.Operation{
		OperationID: "rewriteRecipe", Method: http.MethodPut, Path: "/recipes/{id}/text",
		Summary: "Try a written recipe again with changed text", Tags: tags, DefaultStatus: http.StatusAccepted,
	}, s.rewriteRecipe)

	huma.Register(api, huma.Operation{
		OperationID: "setRecipePhoto", Method: http.MethodPut, Path: "/recipes/{id}/photo",
		Summary:      "Set (or replace) a written recipe's photo",
		Description:  "Like a meal's photo: up to 15 MB, stored without its metadata.",
		Tags:         tags,
		MaxBodyBytes: maxPhotoUpload + 64<<10,
	}, s.setRecipePhoto)

	huma.Register(api, huma.Operation{
		OperationID: "deleteRecipePhoto", Method: http.MethodDelete, Path: "/recipes/{id}/photo",
		Summary: "Remove a written recipe's photo", Tags: tags,
	}, s.deleteRecipePhoto)

	huma.Register(api, huma.Operation{
		OperationID: "shareRecipe", Method: http.MethodPut, Path: "/recipes/{id}/share",
		Summary: "Turn a written recipe's web page on or off", Tags: tags,
	}, s.shareRecipe)
}

// ---- Writing ----

func cleanRecipeText(raw string) (string, error) {
	text := strings.TrimSpace(raw)
	if text == "" {
		return "", huma.Error422UnprocessableEntity("Write your recipe first.")
	}
	return text, nil
}

func (s *Server) writeRecipe(ctx context.Context, in *WriteRecipeInput) (*RecipeOutput, error) {
	if err := s.importsReady(); err != nil {
		return nil, err
	}
	text, err := cleanRecipeText(in.Body.Text)
	if err != nil {
		return nil, err
	}
	row, err := s.startImport(ctx, nil, func(q *dbgen.Queries) (dbgen.Recipe, error) {
		return q.CreateWrittenRecipe(ctx, dbgen.CreateWrittenRecipeParams{UserID: s.userID(ctx), SourceText: &text})
	})
	if err != nil {
		return nil, err
	}
	return s.recipeOutput(ctx, row)
}

func (s *Server) rewriteRecipe(ctx context.Context, in *RewriteRecipeInput) (*RecipeOutput, error) {
	if err := s.importsReady(); err != nil {
		return nil, err
	}
	text, err := cleanRecipeText(in.Body.Text)
	if err != nil {
		return nil, err
	}
	current, err := s.ownRecipe(ctx, in.ID)
	if err != nil {
		return nil, err
	}
	row, err := s.startImport(ctx, nil, func(q *dbgen.Queries) (dbgen.Recipe, error) {
		return q.RewriteRecipe(ctx, dbgen.RewriteRecipeParams{ID: current.ID, UserID: current.UserID, SourceText: &text})
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, huma.Error409Conflict("This recipe can’t be written again. Edit it instead.")
	}
	if err != nil {
		return nil, err
	}
	return s.recipeOutput(ctx, row)
}

// runWrittenJob makes a recipe from text. Results are as for runImportJob.
func (s *Server) runWrittenJob(ctx context.Context, job dbgen.Recipe) (failure string, err error) {
	draft, err := s.drafter.DraftText(ctx, *job.SourceText)
	if err != nil {
		return "", fmt.Errorf("draft: %w", err)
	}
	clean := cleanDraft(draft, 0)
	if clean == nil {
		return "not_recipe", nil
	}
	_, err = s.saveImport(ctx, job.ID, &ReelMedia{}, clean, nil, nil)
	return "", err
}

// ownWrittenRecipe is a finished recipe this person wrote.
func (s *Server) ownWrittenRecipe(ctx context.Context, rawID string) (dbgen.Recipe, error) {
	r, err := s.ownRecipe(ctx, rawID)
	if err != nil {
		return r, err
	}
	if r.SourceText == nil {
		return r, huma.Error409Conflict("Only recipes you wrote can have your photo or be shared.")
	}
	if r.Status != "ready" {
		return r, huma.Error409Conflict("The recipe isn’t ready yet.")
	}
	return r, nil
}

// ---- Photo ----

func (s *Server) setRecipePhoto(ctx context.Context, in *RecipePhotoUpload) (*RecipeOutput, error) {
	if s.photos == nil {
		return nil, huma.Error503ServiceUnavailable("Photo storage isn't set up on this server yet.")
	}
	recipe, err := s.ownWrittenRecipe(ctx, in.ID)
	if err != nil {
		return nil, err
	}
	file := in.RawBody.Data().Photo
	defer file.Close()
	raw, err := io.ReadAll(io.LimitReader(file, maxPhotoUpload+1))
	if err != nil {
		return nil, err
	}
	if len(raw) > maxPhotoUpload {
		return nil, huma.Error413RequestEntityTooLarge("Photos can be up to 15 MB.")
	}
	jpg, w, h, err := processPhoto(raw)
	if err != nil {
		slog.Info("photo rejected", "err", err)
		return nil, huma.Error422UnprocessableEntity("That file isn't a photo we can use. Try a JPEG or PNG.")
	}
	preview, err := linkPreview(jpg)
	if err != nil {
		return nil, err
	}

	key := fmt.Sprintf("recipes/%s/%s.jpg", recipe.ID, uuid.NewString())
	previewKey := strings.TrimSuffix(key, ".jpg") + "-preview.jpg"
	keys := []string{key, previewKey}
	err = errors.Join(
		s.photos.Put(ctx, key, jpg, "image/jpeg"),
		s.photos.Put(ctx, previewKey, preview, "image/jpeg"),
	)
	if err != nil {
		s.deletePhotoFiles(keys)
		slog.Error("store recipe photo", "key", key, "err", err)
		return nil, huma.Error503ServiceUnavailable("Couldn't save the photo right now. Try again in a moment.")
	}
	row, err := s.replaceRecipePhoto(ctx, recipe.ID, &dbgen.InsertRecipePhotoParams{
		RecipeID: recipe.ID, StorageKey: key, PreviewKey: &previewKey, Width: int32(w), Height: int32(h),
	})
	if err != nil {
		s.deletePhotoFiles(keys)
		return nil, err
	}
	return s.recipeOutput(ctx, row)
}

func (s *Server) deleteRecipePhoto(ctx context.Context, in *RecipeIDParam) (*RecipeOutput, error) {
	recipe, err := s.ownWrittenRecipe(ctx, in.ID)
	if err != nil {
		return nil, err
	}
	row, err := s.replaceRecipePhoto(ctx, recipe.ID, nil)
	if err != nil {
		return nil, err
	}
	return s.recipeOutput(ctx, row)
}

// replaceRecipePhoto swaps a written recipe's only photo; nil leaves it without one.
func (s *Server) replaceRecipePhoto(ctx context.Context, recipeID uuid.UUID, photo *dbgen.InsertRecipePhotoParams) (dbgen.Recipe, error) {
	var row dbgen.Recipe
	var old []string
	err := s.inTx(ctx, func(q *dbgen.Queries) error {
		var err error
		if old, err = q.DeleteRecipeImages(ctx, recipeID); err != nil {
			return err
		}
		var cover pgtype.UUID
		if photo != nil {
			img, err := q.InsertRecipePhoto(ctx, *photo)
			if err != nil {
				return err
			}
			cover = pgtype.UUID{Bytes: img.ID, Valid: true}
		}
		row, err = q.SetRecipeCover(ctx, dbgen.SetRecipeCoverParams{ID: recipeID, CoverImageID: cover})
		return err
	})
	if err == nil {
		s.deletePhotoFiles(old)
	}
	return row, err
}

// The size link previews are made for. WhatsApp drops pictures much over 300 KB.
const previewWidth, previewHeight = 1200, 630

// linkPreview crops a photo to the middle, in the shape chat apps show.
func linkPreview(jpg []byte) ([]byte, error) {
	src, err := jpeg.Decode(bytes.NewReader(jpg))
	if err != nil {
		return nil, err
	}
	b := src.Bounds()
	w, h := b.Dx(), b.Dx()*previewHeight/previewWidth
	if h > b.Dy() {
		w, h = b.Dy()*previewWidth/previewHeight, b.Dy()
	}
	x, y := b.Min.X+(b.Dx()-w)/2, b.Min.Y+(b.Dy()-h)/2
	out := image.NewRGBA(image.Rect(0, 0, previewWidth, previewHeight))
	draw.CatmullRom.Scale(out, out.Bounds(), src, image.Rect(x, y, x+max(w, 1), y+max(h, 1)), draw.Src, nil)
	var buf bytes.Buffer
	for _, quality := range []int{80, 65, 50} {
		buf.Reset()
		if err := jpeg.Encode(&buf, out, &jpeg.Options{Quality: quality}); err != nil {
			return nil, err
		}
		if buf.Len() < 300<<10 {
			break
		}
	}
	return buf.Bytes(), nil
}

// ---- Sharing ----

func (s *Server) shareRecipe(ctx context.Context, in *ShareRecipeInput) (*RecipeOutput, error) {
	recipe, err := s.ownWrittenRecipe(ctx, in.ID)
	if err != nil {
		return nil, err
	}
	code := newShareCode()
	row, err := s.q.SetRecipeShared(ctx, dbgen.SetRecipeSharedParams{
		ID: recipe.ID, UserID: recipe.UserID, Code: &code, Shared: in.Body.Shared,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, recipeNotFound()
	}
	if err != nil {
		return nil, err
	}
	return s.recipeOutput(ctx, row)
}

// No vowels, so codes don't spell words, and nothing that looks like something else.
const shareAlphabet = "23456789bcdfghjkmnpqrstvwxz"

// newShareCode can't be guessed (57 bits), because the link is the only thing protecting the page.
func newShareCode() string {
	out := make([]byte, 0, 12)
	buf := make([]byte, 32)
	for len(out) < cap(out) {
		_, _ = rand.Read(buf)
		for _, b := range buf {
			// Skipping the top few values keeps every letter equally likely.
			if limit := 256 - 256%len(shareAlphabet); int(b) < limit && len(out) < cap(out) {
				out = append(out, shareAlphabet[int(b)%len(shareAlphabet)])
			}
		}
	}
	return string(out)
}
