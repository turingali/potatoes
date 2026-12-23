package api

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"potatoes/backend/internal/db/dbgen"
)

// ---- Types ----

// Recipe is a recipe imported from a reel. While it's being made (status "processing") only
// the source is known; a failed import says why in Failure.
type Recipe struct {
	ID       uuid.UUID     `json:"id"`
	Status   string        `json:"status" enum:"processing,ready,failed"`
	Failure  *string       `json:"failure" nullable:"true" enum:"fetch_failed,too_long,no_speech,not_recipe,error" doc:"Why the import failed; null unless status is failed"`
	Title    string        `json:"title"`
	Servings float64       `json:"servings" doc:"How many servings the ingredients make"`
	Source   *RecipeSource `json:"source,omitempty" doc:"The reel it came from; absent for uploaded videos"`
	// The whole recipe; divide by servings for one serving.
	Ingredients []Item    `json:"ingredients"`
	Totals      Totals    `json:"totals" doc:"Sum over all ingredients (the whole recipe)"`
	Steps       []string  `json:"steps"`
	Cover       *Photo    `json:"cover,omitempty" doc:"Absent until it has images"`
	Images      []Photo   `json:"images" doc:"Stills from the video, in order"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

// RecipeSummary is a recipe in a list: no ingredients, steps or other images.
type RecipeSummary struct {
	ID        uuid.UUID     `json:"id"`
	Status    string        `json:"status" enum:"processing,ready,failed"`
	Failure   *string       `json:"failure" nullable:"true" enum:"fetch_failed,too_long,no_speech,not_recipe,error"`
	Title     string        `json:"title"`
	Servings  float64       `json:"servings"`
	Source    *RecipeSource `json:"source,omitempty"`
	Totals    Totals        `json:"totals" doc:"Whole recipe"`
	Cover     *Photo        `json:"cover,omitempty"`
	CreatedAt time.Time     `json:"createdAt"`
}

type RecipeSource struct {
	URL    string  `json:"url"`
	Author *string `json:"author" nullable:"true" doc:"The reel's creator, when known"`
}

// RecipeInput replaces a recipe's editable parts after review.
type RecipeInput struct {
	Title        string      `json:"title" minLength:"1" maxLength:"200"`
	Servings     float64     `json:"servings" exclusiveMinimum:"0" maximum:"100"`
	Ingredients  []ItemInput `json:"ingredients" minItems:"1" maxItems:"50"`
	Steps        []string    `json:"steps" maxItems:"40" doc:"In order; each up to 1,000 characters"`
	CoverImageID *uuid.UUID  `json:"coverImageId,omitempty" nullable:"true" doc:"One of the recipe's images; omit to keep the cover"`
}

type RecipeIDParam struct {
	ID string `path:"id" format:"uuid" doc:"Recipe ID"`
}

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

type UpdateRecipeInput struct {
	RecipeIDParam
	Body RecipeInput
}

type RecipeOutput struct{ Body Recipe }

type ListRecipesOutput struct {
	Body struct {
		Recipes []RecipeSummary `json:"recipes"`
	}
}

const (
	maxRecipeVideo   = 100 << 20 // bytes
	maxRecipeSteps   = 40
	maxRecipeStepLen = 1000
)

// ---- Routes ----

func (s *Server) registerRecipes(api huma.API) {
	tags := []string{"Recipes"}

	huma.Register(api, huma.Operation{
		OperationID: "listRecipes", Method: http.MethodGet, Path: "/recipes",
		Summary: "List my recipes, newest first", Tags: tags,
	}, s.listRecipes)

	huma.Register(api, huma.Operation{
		OperationID: "importRecipe", Method: http.MethodPost, Path: "/recipes/import",
		Summary:     "Make a recipe from an Instagram reel link",
		Description: "Returns right away with status \"processing\"; poll GET /recipes/{id}. Importing the same reel again returns the recipe you already have.",
		Tags:        tags, DefaultStatus: http.StatusAccepted,
	}, s.importRecipe)

	huma.Register(api, huma.Operation{
		OperationID: "uploadRecipe", Method: http.MethodPost, Path: "/recipes/upload",
		Summary:     "Make a recipe from a video file",
		Description: "For reels saved to the phone. Video up to 100 MB and 5 minutes. Processed like /recipes/import.",
		Tags:        tags, DefaultStatus: http.StatusAccepted, MaxBodyBytes: maxRecipeVideo + 64<<10,
	}, s.uploadRecipe)

	huma.Register(api, huma.Operation{
		OperationID: "getRecipe", Method: http.MethodGet, Path: "/recipes/{id}",
		Summary: "Get a recipe", Tags: tags,
	}, s.getRecipe)

	huma.Register(api, huma.Operation{
		OperationID: "updateRecipe", Method: http.MethodPut, Path: "/recipes/{id}",
		Summary: "Edit a recipe (once it's ready)", Tags: tags,
	}, s.updateRecipe)

	huma.Register(api, huma.Operation{
		OperationID: "deleteRecipe", Method: http.MethodDelete, Path: "/recipes/{id}",
		Summary: "Delete a recipe", Tags: tags, DefaultStatus: http.StatusNoContent,
	}, s.deleteRecipe)

	huma.Register(api, huma.Operation{
		OperationID: "retryRecipe", Method: http.MethodPost, Path: "/recipes/{id}/retry",
		Summary: "Try a failed import again", Tags: tags, DefaultStatus: http.StatusAccepted,
	}, s.retryRecipe)

	huma.Register(api, huma.Operation{
		OperationID: "retryRecipeWithVideo", Method: http.MethodPut, Path: "/recipes/{id}/video",
		Summary:     "Try a failed import again with the video file",
		Description: "When the link couldn't be opened: save the reel to the phone and send it here.",
		Tags:        tags, DefaultStatus: http.StatusAccepted, MaxBodyBytes: maxRecipeVideo + 64<<10,
	}, s.retryRecipeWithVideo)
}

func recipeNotFound() error { return huma.Error404NotFound("Recipe not found.") }

func (s *Server) importsReady() error {
	if s.media == nil || s.drafter == nil || s.photos == nil {
		return huma.Error503ServiceUnavailable("Recipe import isn't set up on this server yet.")
	}
	return nil
}

// ---- Reel links ----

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

// ---- Handlers ----

func (s *Server) listRecipes(ctx context.Context, _ *struct{}) (*ListRecipesOutput, error) {
	rows, err := s.q.ListRecipes(ctx, s.userID(ctx))
	if err != nil {
		return nil, err
	}
	out := &ListRecipesOutput{}
	out.Body.Recipes = make([]RecipeSummary, 0, len(rows))
	for _, r := range rows {
		sum := RecipeSummary{
			ID: r.ID, Status: r.Status, Failure: r.Failure, Title: r.Title, Servings: r.Servings,
			Source:    recipeSource(r.SourceUrl, r.SourceAuthor),
			CreatedAt: r.CreatedAt,
			Totals: Totals{
				Kcal: r.Kcal, ProteinG: r.ProteinG, CarbsG: r.CarbsG, FatG: r.FatG, FiberG: r.FiberG,
				ItemsMissingKcal: int(r.ItemsMissingKcal),
			},
		}
		if r.CoverKey != nil && s.photos != nil {
			u, err := s.photos.SignedURL(ctx, *r.CoverKey, photoURLTTL)
			if err != nil {
				return nil, err
			}
			sum.Cover = &Photo{ID: uuid.UUID(r.CoverID.Bytes), URL: u, Width: deref32(r.CoverWidth), Height: deref32(r.CoverHeight)}
		}
		out.Body.Recipes = append(out.Body.Recipes, sum)
	}
	return out, nil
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

func (s *Server) getRecipe(ctx context.Context, in *RecipeIDParam) (*RecipeOutput, error) {
	row, err := s.ownRecipe(ctx, in.ID)
	if err != nil {
		return nil, err
	}
	return s.recipeOutput(ctx, row)
}

func (s *Server) updateRecipe(ctx context.Context, in *UpdateRecipeInput) (*RecipeOutput, error) {
	current, err := s.ownRecipe(ctx, in.ID)
	if err != nil {
		return nil, err
	}
	if current.Status != "ready" {
		return nil, huma.Error409Conflict("The recipe can be edited once it’s ready.")
	}
	steps, err := cleanSteps(in.Body.Steps)
	if err != nil {
		return nil, err
	}
	var cover pgtype.UUID
	if in.Body.CoverImageID != nil {
		cover = pgtype.UUID{Bytes: *in.Body.CoverImageID, Valid: true}
	}
	var row dbgen.Recipe
	err = s.inTx(ctx, func(q *dbgen.Queries) error {
		var err error
		row, err = q.UpdateRecipe(ctx, dbgen.UpdateRecipeParams{
			ID: current.ID, UserID: current.UserID, Title: strings.TrimSpace(in.Body.Title),
			Servings: in.Body.Servings, Steps: steps, CoverImageID: cover,
		})
		if err != nil {
			return err
		}
		if err := q.DeleteRecipeIngredients(ctx, row.ID); err != nil {
			return err
		}
		_, err = q.InsertRecipeIngredients(ctx, ingredientRows(row.ID, in.Body.Ingredients))
		return err
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, huma.Error409Conflict("The recipe can be edited once it’s ready.")
	}
	if err != nil {
		return nil, err
	}
	return s.recipeOutput(ctx, row)
}

func (s *Server) deleteRecipe(ctx context.Context, in *RecipeIDParam) (*struct{}, error) {
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return nil, recipeNotFound()
	}
	// A recipe with no files returns no rows, so check it existed separately.
	if _, err := s.ownRecipe(ctx, in.ID); err != nil {
		return nil, err
	}
	keys, err := s.q.DeleteRecipe(ctx, dbgen.DeleteRecipeParams{ID: id, UserID: s.userID(ctx)})
	if err != nil {
		return nil, err
	}
	s.deletePhotoFiles(keys)
	return nil, nil
}

func (s *Server) ownRecipe(ctx context.Context, rawID string) (dbgen.Recipe, error) {
	id, err := uuid.Parse(rawID)
	if err != nil {
		return dbgen.Recipe{}, recipeNotFound()
	}
	row, err := s.q.GetRecipe(ctx, dbgen.GetRecipeParams{ID: id, UserID: s.userID(ctx)})
	if errors.Is(err, pgx.ErrNoRows) {
		return dbgen.Recipe{}, recipeNotFound()
	}
	return row, err
}

// ---- Output ----

func (s *Server) recipeOutput(ctx context.Context, r dbgen.Recipe) (*RecipeOutput, error) {
	ids := []uuid.UUID{r.ID}
	ingRows, err := s.q.ListRecipeIngredients(ctx, ids)
	if err != nil {
		return nil, err
	}
	imgRows, err := s.q.ListRecipeImages(ctx, ids)
	if err != nil {
		return nil, err
	}
	items := make([]Item, len(ingRows))
	for i, it := range ingRows {
		items[i] = Item{it.ID, it.Name, it.Amount, it.Unit, it.Kcal, it.ProteinG, it.CarbsG, it.FatG, it.FiberG}
	}
	out := &RecipeOutput{Body: Recipe{
		ID: r.ID, Status: r.Status, Failure: r.Failure, Title: r.Title, Servings: r.Servings,
		Source: recipeSource(r.SourceUrl, r.SourceAuthor), Ingredients: items, Totals: totalsOf(items),
		Steps: r.Steps, Images: make([]Photo, 0, len(imgRows)), CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
	}}
	if out.Body.Steps == nil {
		out.Body.Steps = []string{}
	}
	if s.photos != nil {
		for _, img := range imgRows {
			u, err := s.photos.SignedURL(ctx, img.StorageKey, photoURLTTL)
			if err != nil {
				return nil, err
			}
			p := Photo{ID: img.ID, URL: u, Width: img.Width, Height: img.Height}
			out.Body.Images = append(out.Body.Images, p)
			if r.CoverImageID.Valid && uuid.UUID(r.CoverImageID.Bytes) == img.ID {
				out.Body.Cover = &p
			}
		}
	}
	return out, nil
}

func recipeSource(link, author *string) *RecipeSource {
	if link == nil {
		return nil
	}
	return &RecipeSource{URL: *link, Author: author}
}

func deref32(v *int32) int32 {
	if v == nil {
		return 0
	}
	return *v
}

func ingredientRows(recipeID uuid.UUID, items []ItemInput) []dbgen.InsertRecipeIngredientsParams {
	rows := make([]dbgen.InsertRecipeIngredientsParams, len(items))
	for i, it := range items {
		rows[i] = dbgen.InsertRecipeIngredientsParams{
			RecipeID: recipeID, Position: int32(i), Name: strings.TrimSpace(it.Name), Amount: it.Amount, Unit: it.Unit,
			Kcal: it.Kcal, ProteinG: it.ProteinG, CarbsG: it.CarbsG, FatG: it.FatG, FiberG: it.FiberG,
		}
	}
	return rows
}

func cleanSteps(in []string) ([]string, error) {
	steps := make([]string, 0, len(in))
	for _, st := range in {
		if st = strings.TrimSpace(st); st == "" {
			continue
		}
		if len([]rune(st)) > maxRecipeStepLen {
			return nil, huma.Error422UnprocessableEntity("Each step can be up to 1,000 characters.")
		}
		steps = append(steps, st)
	}
	return steps, nil
}
