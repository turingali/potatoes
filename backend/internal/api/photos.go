package api

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	_ "image/png" // decoders for uploads
	"io"
	"log/slog"
	"net/http"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"

	"potatoes/backend/internal/db/dbgen"
)

// PhotoStore keeps photo files. The bucket is private: clients only ever get short-lived
// signed links, and only for photos they're allowed to see.
type PhotoStore interface {
	Put(ctx context.Context, key string, data []byte, contentType string) error
	// PutReader streams a large file (an uploaded video) without holding it in memory.
	PutReader(ctx context.Context, key string, r io.Reader, size int64, contentType string) error
	Delete(ctx context.Context, key string) error
	SignedURL(ctx context.Context, key string, ttl time.Duration) (string, error)
}

// R2Store is Cloudflare R2 through its S3-compatible API.
type R2Store struct {
	client *minio.Client
	bucket string
}

func NewR2Store(accountID, accessKeyID, secretAccessKey, bucket string) (*R2Store, error) {
	client, err := minio.New(accountID+".r2.cloudflarestorage.com", &minio.Options{
		Creds:  credentials.NewStaticV4(accessKeyID, secretAccessKey, ""),
		Secure: true,
		Region: "auto", // R2's region; also means signing links needs no network call
	})
	if err != nil {
		return nil, err
	}
	return &R2Store{client: client, bucket: bucket}, nil
}

func (r *R2Store) Put(ctx context.Context, key string, data []byte, contentType string) error {
	_, err := r.client.PutObject(ctx, r.bucket, key, bytes.NewReader(data), int64(len(data)),
		minio.PutObjectOptions{ContentType: contentType, CacheControl: "private, max-age=31536000, immutable"})
	return err
}

func (r *R2Store) PutReader(ctx context.Context, key string, rd io.Reader, size int64, contentType string) error {
	_, err := r.client.PutObject(ctx, r.bucket, key, rd, size, minio.PutObjectOptions{ContentType: contentType})
	return err
}

func (r *R2Store) Delete(ctx context.Context, key string) error {
	return r.client.RemoveObject(ctx, r.bucket, key, minio.RemoveObjectOptions{})
}

func (r *R2Store) SignedURL(ctx context.Context, key string, ttl time.Duration) (string, error) {
	u, err := r.client.PresignedGetObject(ctx, r.bucket, key, ttl, nil)
	if err != nil {
		return "", err
	}
	return u.String(), nil
}

// ---- Processing ----

const (
	maxPhotoUpload = 15 << 20 // bytes
	maxPhotoPixels = 50_000_000
	photoMaxEdge   = 1600
	photoQuality   = 82
	// Signed links outlive a day of app use; the app caches images by photo ID, not URL.
	photoURLTTL = 24 * time.Hour
)

var errNotAnImage = errors.New("not a supported image")

// processPhoto decodes and re-encodes the upload as an upright JPEG no larger than photoMaxEdge.
// Re-encoding keeps only pixels: EXIF (including GPS location), XMP and other metadata are
// dropped whatever the phone sent, which matters once photos can be shared.
func processPhoto(data []byte) (out []byte, width, height int, err error) {
	cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return nil, 0, 0, errNotAnImage
	}
	if cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width*cfg.Height > maxPhotoPixels {
		return nil, 0, 0, fmt.Errorf("%w: %dx%d", errNotAnImage, cfg.Width, cfg.Height)
	}
	src, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, 0, 0, errNotAnImage
	}
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	if long := max(w, h); long > photoMaxEdge {
		w, h = max(1, w*photoMaxEdge/long), max(1, h*photoMaxEdge/long)
	}
	scaled := image.NewRGBA(image.Rect(0, 0, w, h))
	if w == b.Dx() && h == b.Dy() {
		// Already small enough (the app shrinks before upload): a plain copy, no resampling.
		draw.Draw(scaled, scaled.Bounds(), src, b.Min, draw.Src)
	} else {
		draw.CatmullRom.Scale(scaled, scaled.Bounds(), src, b, draw.Src, nil)
	}
	upright := orient(scaled, exifOrientation(data)) // after scaling: fewer pixels to move
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, upright, &jpeg.Options{Quality: photoQuality}); err != nil {
		return nil, 0, 0, err
	}
	return buf.Bytes(), upright.Bounds().Dx(), upright.Bounds().Dy(), nil
}

// ---- Meals ----

// Photo is a meal photo. URL is a signed link that expires; cache images by ID.
type Photo struct {
	ID     uuid.UUID `json:"id"`
	URL    string    `json:"url" doc:"Signed link, valid for about a day"`
	Width  int32     `json:"width"`
	Height int32     `json:"height"`
}

// mealPhotos returns each meal's photo (one per meal for now), keyed by meal ID.
func (s *Server) mealPhotos(ctx context.Context, q *dbgen.Queries, mealIDs []uuid.UUID) (map[uuid.UUID]*Photo, error) {
	out := map[uuid.UUID]*Photo{}
	if s.photos == nil || len(mealIDs) == 0 {
		return out, nil
	}
	rows, err := q.ListMealPhotos(ctx, mealIDs)
	if err != nil {
		return nil, err
	}
	for _, r := range rows {
		url, err := s.photos.SignedURL(ctx, r.StorageKey, photoURLTTL)
		if err != nil {
			return nil, err
		}
		out[r.MealID] = &Photo{ID: r.ID, URL: url, Width: r.Width, Height: r.Height} // newest wins
	}
	return out, nil
}

// deletePhotoFiles removes files after their rows are gone. A failure leaves an orphaned
// file (logged), never a row pointing at nothing.
func (s *Server) deletePhotoFiles(keys []string) {
	if s.photos == nil {
		return
	}
	for _, k := range keys {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		if err := s.photos.Delete(ctx, k); err != nil {
			slog.Warn("delete photo file", "key", k, "err", err)
		}
		cancel()
	}
}

type MealPhotoUpload struct {
	MealIDParam
	RawBody huma.MultipartFormFiles[struct {
		// Some phones label files generically; every upload is decoded, so the label isn't trusted anyway.
		Photo huma.FormFile `form:"photo" contentType:"image/jpeg,image/png,image/webp,application/octet-stream" required:"true"`
	}]
}

func (s *Server) registerMealPhotos(api huma.API) {
	tags := []string{"Meals"}

	huma.Register(api, huma.Operation{
		OperationID: "setMealPhoto", Method: http.MethodPut, Path: "/meals/{id}/photo",
		Summary:      "Set (or replace) a meal's photo",
		Description:  "JPEG, PNG or WebP up to 15 MB. Stored as a JPEG at most 1600px on the long edge, with all metadata (including location) removed.",
		Tags:         tags,
		MaxBodyBytes: maxPhotoUpload + 64<<10,
	}, s.setMealPhoto)

	huma.Register(api, huma.Operation{
		OperationID: "deleteMealPhoto", Method: http.MethodDelete, Path: "/meals/{id}/photo",
		Summary: "Remove a meal's photo", Tags: tags,
	}, s.deleteMealPhoto)
}

func (s *Server) ownMeal(ctx context.Context, rawID string) (dbgen.Meal, error) {
	id, err := uuid.Parse(rawID)
	if err != nil {
		return dbgen.Meal{}, mealNotFound()
	}
	row, err := s.q.GetMeal(ctx, dbgen.GetMealParams{ID: id, UserID: s.userID(ctx)})
	if errors.Is(err, pgx.ErrNoRows) {
		return dbgen.Meal{}, mealNotFound()
	}
	return row, err
}

func (s *Server) setMealPhoto(ctx context.Context, in *MealPhotoUpload) (*MealOutput, error) {
	if s.photos == nil {
		return nil, huma.Error503ServiceUnavailable("Photo storage isn't set up on this server yet.")
	}
	meal, err := s.ownMeal(ctx, in.ID)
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

	key := "meals/" + uuid.NewString() + ".jpg"
	if err := s.photos.Put(ctx, key, jpg, "image/jpeg"); err != nil {
		slog.Error("store photo", "key", key, "err", err)
		return nil, huma.Error503ServiceUnavailable("Couldn't save the photo right now. Try again in a moment.")
	}
	var old []string
	err = s.inTx(ctx, func(q *dbgen.Queries) error {
		var err error
		if old, err = q.DeleteMealPhotos(ctx, meal.ID); err != nil {
			return err
		}
		_, err = q.InsertMealPhoto(ctx, dbgen.InsertMealPhotoParams{
			MealID: meal.ID, StorageKey: key, Width: int32(w), Height: int32(h),
		})
		return err
	})
	if err != nil {
		s.deletePhotoFiles([]string{key})
		return nil, err
	}
	s.deletePhotoFiles(old)
	return s.mealOutput(ctx, meal)
}

func (s *Server) deleteMealPhoto(ctx context.Context, in *MealIDParam) (*MealOutput, error) {
	meal, err := s.ownMeal(ctx, in.ID)
	if err != nil {
		return nil, err
	}
	keys, err := s.q.DeleteMealPhotos(ctx, meal.ID)
	if err != nil {
		return nil, err
	}
	s.deletePhotoFiles(keys)
	return s.mealOutput(ctx, meal)
}

func (s *Server) mealOutput(ctx context.Context, row dbgen.Meal) (*MealOutput, error) {
	meals, err := s.loadMeals(ctx, s.q, []dbgen.Meal{row})
	if err != nil {
		return nil, err
	}
	return &MealOutput{Body: meals[0]}, nil
}
