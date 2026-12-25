package api

import (
	"context"
	"errors"
	"net/url"
	"regexp"
	"strings"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"potatoes/backend/internal/db/dbgen"
)

// Starting and retrying recipe imports. The work itself happens in recipe_importer.go.

type ImportRecipeInput struct {
	Body struct {
		URL string `json:"url" minLength:"1" maxLength:"500" doc:"Instagram reel link (instagram.com/reel/…)" example:"https://www.instagram.com/reel/C8abc123XYZ/"`
	}
}

// RecipeVideo is a video upload: the reel saved to the phone.
type RecipeVideo struct {
	Video huma.FormFile `form:"video" contentType:"video/mp4,video/quicktime,video/webm,video/3gpp,application/octet-stream" required:"true"`
}

type UploadRecipeInput struct {
	RawBody huma.MultipartFormFiles[RecipeVideo]
}

type RetryRecipeVideoInput struct {
	RecipeIDParam
	RawBody huma.MultipartFormFiles[RecipeVideo]
}

func (s *Server) importsReady() error {
	if s.media == nil || s.drafter == nil || s.photos == nil {
		return huma.Error503ServiceUnavailable("Recipe import isn't set up on this server yet.")
	}
	return nil
}

func (s *Server) importRecipe(ctx context.Context, in *ImportRecipeInput) (*RecipeOutput, error) {
	if err := s.importsReady(); err != nil {
		return nil, err
	}
	link, code, ok := parseReelURL(in.Body.URL)
	if !ok {
		return nil, huma.Error422UnprocessableEntity("That isn’t an Instagram reel link. Copy it from the reel’s Share menu.")
	}
	row, err := s.q.CreateRecipeImport(ctx, dbgen.CreateRecipeImportParams{
		UserID: s.userID(ctx), SourceUrl: &link, SourceShortcode: &code,
	})
	if err != nil {
		return nil, err
	}
	s.wakeImporter()
	return s.recipeOutput(ctx, row)
}

func (s *Server) uploadRecipe(ctx context.Context, in *UploadRecipeInput) (*RecipeOutput, error) {
	if err := s.importsReady(); err != nil {
		return nil, err
	}
	key, err := s.storeVideo(ctx, in.RawBody.Data().Video)
	if err != nil {
		return nil, err
	}
	row, err := s.q.CreateRecipeImport(ctx, dbgen.CreateRecipeImportParams{UserID: s.userID(ctx), UploadKey: &key})
	if err != nil {
		s.deletePhotoFiles([]string{key})
		return nil, err
	}
	s.wakeImporter()
	return s.recipeOutput(ctx, row)
}

func (s *Server) retryRecipe(ctx context.Context, in *RecipeIDParam) (*RecipeOutput, error) {
	if err := s.importsReady(); err != nil {
		return nil, err
	}
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return nil, recipeNotFound()
	}
	row, err := s.q.RequeueRecipe(ctx, dbgen.RequeueRecipeParams{ID: id, UserID: s.userID(ctx)})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, huma.Error409Conflict("Only a failed import can be tried again.")
	}
	if err != nil {
		return nil, err
	}
	s.wakeImporter()
	return s.recipeOutput(ctx, row)
}

func (s *Server) retryRecipeWithVideo(ctx context.Context, in *RetryRecipeVideoInput) (*RecipeOutput, error) {
	if err := s.importsReady(); err != nil {
		return nil, err
	}
	current, err := s.ownRecipe(ctx, in.ID)
	if err != nil {
		return nil, err
	}
	if current.Status != "failed" {
		return nil, huma.Error409Conflict("Only a failed import can be tried again.")
	}
	key, err := s.storeVideo(ctx, in.RawBody.Data().Video)
	if err != nil {
		return nil, err
	}
	row, err := s.q.RequeueRecipe(ctx, dbgen.RequeueRecipeParams{ID: current.ID, UserID: current.UserID, UploadKey: &key})
	if err != nil {
		s.deletePhotoFiles([]string{key})
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, huma.Error409Conflict("Only a failed import can be tried again.")
		}
		return nil, err
	}
	if current.UploadKey != nil {
		s.deletePhotoFiles([]string{*current.UploadKey})
	}
	s.wakeImporter()
	return s.recipeOutput(ctx, row)
}

// storeVideo streams an uploaded video to storage (it's only kept until it's processed).
func (s *Server) storeVideo(ctx context.Context, f huma.FormFile) (string, error) {
	defer f.Close()
	if f.Size <= 0 {
		return "", huma.Error422UnprocessableEntity("That video is empty.")
	}
	if f.Size > maxRecipeVideo {
		return "", huma.Error413RequestEntityTooLarge("Videos can be up to 100 MB.")
	}
	key := "recipe-uploads/" + uuid.NewString()
	if err := s.photos.PutReader(ctx, key, f, f.Size, "application/octet-stream"); err != nil {
		return "", huma.Error503ServiceUnavailable("Couldn’t save the video right now. Try again in a moment.")
	}
	return key, nil
}

var reelPath = regexp.MustCompile(`^/(?:[A-Za-z0-9_.]+/)?(?:reels?|p|tv)/([A-Za-z0-9_-]{5,40})/?$`)

// parseReelURL accepts Instagram reel/post links (with or without tracking parameters) and
// returns the canonical link and its shortcode. Only instagram.com is ever fetched.
func parseReelURL(raw string) (canonical, shortcode string, ok bool) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") {
		return "", "", false
	}
	switch strings.ToLower(u.Hostname()) {
	case "instagram.com", "www.instagram.com", "m.instagram.com":
	default:
		return "", "", false
	}
	m := reelPath.FindStringSubmatch(u.EscapedPath())
	if m == nil {
		return "", "", false
	}
	return "https://www.instagram.com/reel/" + m[1] + "/", m[1], true
}
