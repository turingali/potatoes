package api_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"

	"potatoes/backend/internal/api"
)

// fakeMedia stands in for the media service.
type fakeMedia struct {
	mu   sync.Mutex
	err  error
	got  []api.MediaSource
	text string
}

func (f *fakeMedia) Extract(_ context.Context, src api.MediaSource) (*api.ReelMedia, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.got = append(f.got, src)
	if f.err != nil {
		return nil, f.err
	}
	return &api.ReelMedia{
		Caption: "Protein oats 🥣", Author: "fitcook", Transcript: f.text, Language: "en",
		Frames: []api.Frame{
			{JPEG: []byte("frame-0"), Width: 640, Height: 1136},
			{JPEG: []byte("frame-1"), Width: 640, Height: 1136},
		},
	}, nil
}

// fakeDrafter stands in for Claude; it returns whatever the test sets.
type fakeDrafter struct {
	draft *api.RecipeDraft
	err   error
	calls int
	text  string
}

func (f *fakeDrafter) Draft(context.Context, *api.ReelMedia) (*api.RecipeDraft, error) {
	f.calls++
	return f.draft, f.err
}

func (f *fakeDrafter) DraftText(_ context.Context, text string) (*api.RecipeDraft, error) {
	f.calls++
	f.text = text
	return f.draft, f.err
}

func ptr[T any](v T) *T { return &v }

// drafted is ingredients whose amounts the source gave.
func drafted(items ...api.ItemInput) []api.DraftIngredient {
	out := make([]api.DraftIngredient, len(items))
	for i, it := range items {
		out[i].ItemInput = it
	}
	return out
}

func oatsDraft() *api.RecipeDraft {
	return &api.RecipeDraft{
		IsRecipe: true, Title: "  Protein Oats ", Servings: 2, CoverFrame: 1,
		Ingredients: drafted(
			api.ItemInput{Name: "Rolled oats", Amount: 100, Unit: "g", Kcal: ptr[int32](380), ProteinG: ptr(13.0), CarbsG: ptr(67.0), FatG: ptr(7.0), FiberG: ptr(10.0)},
			api.ItemInput{Name: "Milk", Amount: 400, Unit: "ml", Kcal: ptr[int32](250), ProteinG: ptr(13.0), CarbsG: ptr(19.0), FatG: ptr(13.0), FiberG: ptr(0.0)},
			// Bad model output the server must clean up:
			api.ItemInput{Name: "  ", Amount: 1, Unit: "g"},                                                          // no name → dropped
			api.ItemInput{Name: "Whey", Amount: 30, Unit: "handful", Kcal: ptr[int32](99999), ProteinG: ptr(5000.0)}, // unit + numbers clamped
		),
		Steps: []string{"Soak the oats.", "  ", "Stir in the whey."},
	}
}

func recipeSetup(t *testing.T) (*client, *api.Server, *fakeMedia, *fakeDrafter, *memStore) {
	media := &fakeMedia{text: "take hundred grams oats"}
	drafter := &fakeDrafter{draft: oatsDraft()}
	store := &memStore{files: map[string][]byte{}}
	srv, server := setupServer(t, api.Options{VerifyGoogle: fakeGoogle, Photos: store, Media: media, Drafter: drafter})
	c := &client{t: t, srv: srv}
	c.signIn("google:rita-sub:rita@example.com")
	return c, server, media, drafter, store
}

func runImporter(t *testing.T, s *api.Server) {
	t.Helper()
	for {
		worked, err := s.ProcessNextRecipe(context.Background())
		if err != nil {
			t.Logf("import attempt failed: %v", err)
		}
		if !worked {
			return
		}
	}
}

func (c *client) uploadVideo(method, path string, data []byte) (int, map[string]any) {
	c.t.Helper()
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	h := map[string][]string{
		"Content-Disposition": {`form-data; name="video"; filename="reel.mp4"`},
		"Content-Type":        {"video/mp4"},
	}
	part, _ := mw.CreatePart(h)
	_, _ = part.Write(data)
	_ = mw.Close()
	req, _ := http.NewRequest(method, c.srv.URL+path, &body)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	req.Header.Set("Authorization", "Bearer "+c.token)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		c.t.Fatal(err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	var out map[string]any
	_ = json.Unmarshal(raw, &out)
	return res.StatusCode, out
}

func TestRecipeImportFromLink(t *testing.T) {
	c, server, media, _, store := recipeSetup(t)

	s, r := c.do("POST", "/recipes/import", map[string]any{"url": "https://www.instagram.com/reel/C8abc123XYZ/?igsh=tracking"})
	if s != 202 || r["status"] != "processing" {
		t.Fatalf("import: %d %v", s, r)
	}
	id := r["id"].(string)
	if src := r["source"].(map[string]any); src["url"] != "https://www.instagram.com/reel/C8abc123XYZ/" {
		t.Errorf("link not canonical: %v", src["url"])
	}

	t.Run("the same reel again returns the same recipe", func(t *testing.T) {
		_, again := c.do("POST", "/recipes/import", map[string]any{"url": "https://instagram.com/reels/C8abc123XYZ"})
		if again["id"] != id {
			t.Errorf("got a second recipe %v", again["id"])
		}
	})

	runImporter(t, server)
	if len(media.got) != 1 || media.got[0].ReelURL != "https://www.instagram.com/reel/C8abc123XYZ/" {
		t.Fatalf("media service got %+v", media.got)
	}

	_, got := c.do("GET", "/recipes/"+id, nil)
	if got["status"] != "ready" || got["title"] != "Protein Oats" || got["servings"] != 2.0 {
		t.Fatalf("recipe: %v", got)
	}
	ings := got["ingredients"].([]any)
	if len(ings) != 3 {
		t.Fatalf("ingredients = %d, want 3 (blank name dropped)", len(ings))
	}
	whey := ings[2].(map[string]any)
	if whey["unit"] != "serving" || whey["kcal"] != 10000.0 || whey["proteinG"] != 1000.0 {
		t.Errorf("model output not clamped: %v", whey)
	}
	if steps := got["steps"].([]any); len(steps) != 2 {
		t.Errorf("steps = %v", steps)
	}
	if src := got["source"].(map[string]any); src["author"] != "fitcook" {
		t.Errorf("author = %v", src["author"])
	}
	images := got["images"].([]any)
	cover := got["cover"].(map[string]any)
	if len(images) != 2 || cover["id"] != images[1].(map[string]any)["id"] {
		t.Errorf("cover should be the still the drafter picked: %v / %v", cover, images)
	}
	if len(store.files) != 2 {
		t.Errorf("stored files = %d, want the 2 stills", len(store.files))
	}
	approx(t, "recipe kcal", got["totals"].(map[string]any)["kcal"], 380+250+10000)

	t.Run("list shows the cover and totals without the details", func(t *testing.T) {
		_, list := c.do("GET", "/recipes", nil)
		rs := list["recipes"].([]any)
		if len(rs) != 1 {
			t.Fatalf("recipes = %d", len(rs))
		}
		r := rs[0].(map[string]any)
		approx(t, "list kcal", r["totals"].(map[string]any)["kcal"], 380+250+10000)
		if r["cover"] == nil || r["ingredients"] != nil {
			t.Errorf("summary = %v", r)
		}
	})

	t.Run("edit after review", func(t *testing.T) {
		firstImage := images[0].(map[string]any)["id"]
		s, ed := c.do("PUT", "/recipes/"+id, map[string]any{
			"title": "Overnight oats", "servings": 1, "coverImageId": firstImage,
			"ingredients": []map[string]any{item("Oats", 50, "g", 190, 6.5, 33.5, 3.5)},
			"steps":       []string{"Mix.", " "},
		})
		if s != 200 || ed["title"] != "Overnight oats" || len(ed["ingredients"].([]any)) != 1 || len(ed["steps"].([]any)) != 1 {
			t.Fatalf("edit: %d %v", s, ed)
		}
		if ed["cover"].(map[string]any)["id"] != firstImage {
			t.Errorf("cover not changed")
		}
	})

	t.Run("someone else can't see it", func(t *testing.T) {
		other := &client{t: t, srv: c.srv}
		other.signIn("google:omar2-sub:omar2@example.com")
		if s, _ := other.do("GET", "/recipes/"+id, nil); s != 404 {
			t.Errorf("status %d", s)
		}
	})

	t.Run("delete removes the rows and the files", func(t *testing.T) {
		if s, _ := c.do("DELETE", "/recipes/"+id, nil); s != 204 {
			t.Fatalf("delete: %d", s)
		}
		if len(store.files) != 0 {
			t.Errorf("files left: %d", len(store.files))
		}
		if s, _ := c.do("GET", "/recipes/"+id, nil); s != 404 {
			t.Errorf("after delete: %d", s)
		}
	})
}

func TestRecipeImportRejectsOtherLinks(t *testing.T) {
	c, _, _, _, _ := recipeSetup(t)
	for _, u := range []string{
		"https://example.com/reel/abc12345",
		"https://www.instagram.com.evil.example/reel/abc12345/",
		"https://www.instagram.com/someuser/",
		"javascript:alert(1)",
		"http://169.254.169.254/latest/meta-data",
	} {
		if s, _ := c.do("POST", "/recipes/import", map[string]any{"url": u}); s != 422 {
			t.Errorf("%s: status %d, want 422", u, s)
		}
	}
}

func TestRecipeImportFallsBackToUpload(t *testing.T) {
	c, server, media, _, store := recipeSetup(t)
	media.err = api.ErrReelUnavailable

	_, r := c.do("POST", "/recipes/import", map[string]any{"url": "https://www.instagram.com/p/Dx9-private_1/"})
	id := r["id"].(string)
	runImporter(t, server)

	_, got := c.do("GET", "/recipes/"+id, nil)
	if got["status"] != "failed" || got["failure"] != "fetch_failed" {
		t.Fatalf("want fetch_failed, got %v", got)
	}

	// Save the reel to the phone and send the file instead.
	media.err = nil
	s, again := c.uploadVideo("PUT", "/recipes/"+id+"/video", []byte("fake mp4 bytes"))
	if s != 202 || again["status"] != "processing" {
		t.Fatalf("retry with video: %d %v", s, again)
	}
	runImporter(t, server)

	last := media.got[len(media.got)-1]
	if last.VideoURL == "" || last.ReelURL != "" {
		t.Fatalf("second attempt should use the uploaded video: %+v", last)
	}
	_, got = c.do("GET", "/recipes/"+id, nil)
	if got["status"] != "ready" {
		t.Fatalf("after upload: %v", got)
	}
	for k := range store.files {
		if strings.HasPrefix(k, "recipe-uploads/") {
			t.Errorf("uploaded video wasn't deleted after processing: %s", k)
		}
	}
}

func TestRecipeImportOutcomes(t *testing.T) {
	t.Run("not a recipe", func(t *testing.T) {
		c, server, _, drafter, store := recipeSetup(t)
		drafter.draft = &api.RecipeDraft{IsRecipe: false}
		_, r := c.do("POST", "/recipes/import", map[string]any{"url": "https://www.instagram.com/reel/NotFood123/"})
		runImporter(t, server)
		_, got := c.do("GET", "/recipes/"+r["id"].(string), nil)
		if got["failure"] != "not_recipe" || len(store.files) != 0 {
			t.Errorf("got %v, files %d", got, len(store.files))
		}
	})

	t.Run("transient errors are retried, then given up", func(t *testing.T) {
		c, server, _, drafter, _ := recipeSetup(t)
		drafter.err = context.DeadlineExceeded
		_, r := c.do("POST", "/recipes/import", map[string]any{"url": "https://www.instagram.com/reel/Flaky12345/"})
		runImporter(t, server)
		if drafter.calls != 3 {
			t.Errorf("attempts = %d, want 3", drafter.calls)
		}
		_, got := c.do("GET", "/recipes/"+r["id"].(string), nil)
		if got["failure"] != "error" {
			t.Fatalf("got %v", got)
		}

		drafter.err, drafter.draft = nil, oatsDraft()
		if s, _ := c.do("POST", "/recipes/"+r["id"].(string)+"/retry", nil); s != 202 {
			t.Fatalf("retry: %d", s)
		}
		runImporter(t, server)
		if _, got = c.do("GET", "/recipes/"+r["id"].(string), nil); got["status"] != "ready" {
			t.Errorf("after retry: %v", got)
		}
	})

	t.Run("a ready recipe can't be retried", func(t *testing.T) {
		c, server, _, _, _ := recipeSetup(t)
		_, r := c.do("POST", "/recipes/import", map[string]any{"url": "https://www.instagram.com/reel/Done12345/"})
		runImporter(t, server)
		if s, _ := c.do("POST", "/recipes/"+r["id"].(string)+"/retry", nil); s != 409 {
			t.Errorf("status %d, want 409", s)
		}
	})

	t.Run("upload a video directly", func(t *testing.T) {
		c, server, media, _, _ := recipeSetup(t)
		s, r := c.uploadVideo("POST", "/recipes/upload", []byte("fake mp4"))
		if s != 202 || r["source"] != nil {
			t.Fatalf("upload: %d %v", s, r)
		}
		runImporter(t, server)
		if media.got[0].VideoURL == "" {
			t.Errorf("media got %+v", media.got)
		}
	})
}

// stuckMedia works until it's told to stop.
type stuckMedia struct{ started chan struct{} }

func (m stuckMedia) Extract(ctx context.Context, _ api.MediaSource) (*api.ReelMedia, error) {
	m.started <- struct{}{}
	<-ctx.Done()
	return nil, ctx.Err()
}

func TestRecipeImportSurvivesShutdowns(t *testing.T) {
	media := stuckMedia{started: make(chan struct{})}
	drafter := &fakeDrafter{draft: oatsDraft()}
	store := &memStore{files: map[string][]byte{}}
	srv, server := setupServer(t, api.Options{VerifyGoogle: fakeGoogle, Photos: store, Media: media, Drafter: drafter})
	c := &client{t: t, srv: srv}
	c.signIn("google:rita-sub:rita@example.com")
	_, r := c.do("POST", "/recipes/import", map[string]any{"url": "https://www.instagram.com/reel/Deploy12345/"})

	// More shutdowns than a job has attempts: each server picks it up at once, and none of them counts.
	for i := range 4 {
		ctx, stop := context.WithCancel(context.Background())
		wait := server.RunRecipeImporter(ctx)
		select {
		case <-media.started:
		case <-time.After(5 * time.Second):
			t.Errorf("server %d didn't pick the recipe up", i+1)
		}
		stop()
		wait()
	}
	if _, got := c.do("GET", "/recipes/"+r["id"].(string), nil); got["status"] != "processing" {
		t.Errorf("got %v, want it still processing", got)
	}
}

func TestRecipeImportNotSetUp(t *testing.T) {
	srv := setup(t, false)
	c := &client{t: t, srv: srv}
	c.signIn("google:zed-sub:zed@example.com")
	if s, _ := c.do("POST", "/recipes/import", map[string]any{"url": "https://www.instagram.com/reel/C8abc123XYZ/"}); s != 503 {
		t.Errorf("status %d, want 503", s)
	}
	if s, list := c.do("GET", "/recipes", nil); s != 200 || len(list["recipes"].([]any)) != 0 {
		t.Errorf("list: %d %v", s, list)
	}
}

func TestRecipeImportMonthlyLimit(t *testing.T) {
	c, server, media, _, store := recipeSetup(t)
	importReel := func(i int) (int, map[string]any) {
		return c.do("POST", "/recipes/import", map[string]any{"url": fmt.Sprintf("https://www.instagram.com/reel/limit%05d/", i)})
	}

	media.err = api.ErrReelUnavailable
	s, r := importReel(100)
	if s != 202 {
		t.Fatalf("import: %d %v", s, r)
	}
	runImporter(t, server)
	failed := r["id"].(string)
	media.err = nil

	var first string
	for i := range 5 {
		s, r := importReel(i)
		if s != 202 {
			t.Fatalf("import %d: %d %v (one that failed doesn't count)", i, s, r)
		}
		if i == 0 {
			first = r["id"].(string)
		}
	}
	runImporter(t, server)
	if s, _ := importReel(5); s != 429 {
		t.Errorf("6th import: %d, want 429", s)
	}
	if s, _ := c.do("POST", "/recipes/"+failed+"/retry", nil); s != 429 {
		t.Errorf("trying a failed one again: %d, want 429", s)
	}
	if s, r := importReel(0); s != 202 || r["id"] != first {
		t.Errorf("a reel you already have: %d %v, want the same recipe", s, r["id"])
	}
	if s, _ := c.do("DELETE", "/recipes/"+first, nil); s != 204 {
		t.Fatalf("delete: %d", s)
	}
	if s, _ := importReel(0); s != 429 {
		t.Errorf("after deleting a recipe: %d, want 429 (it doesn't give the import back)", s)
	}
	before := len(store.files)
	if s, _ := c.uploadVideo("POST", "/recipes/upload", []byte("video")); s != 429 {
		t.Errorf("upload over the limit: %d, want 429", s)
	}
	if len(store.files) != before {
		t.Errorf("%d refused videos left in storage", len(store.files)-before)
	}
	if s, r := c.do("POST", "/recipes/write", map[string]any{"text": "1 cup oats"}); s != 202 {
		t.Errorf("writing one: %d %v, want 202", s, r)
	}

	other := &client{t: t, srv: c.srv}
	other.signIn("google:sam-sub:sam@example.com")
	if s, _ := other.do("POST", "/recipes/import", map[string]any{"url": "https://www.instagram.com/reel/limit00001/"}); s != 202 {
		t.Errorf("someone else: %d, want 202", s)
	}

	testDB(t, "UPDATE recipe_import_starts SET started_at = date_trunc('month', now(), 'UTC') - interval '1 minute'")
	if s, _ := importReel(6); s != 202 {
		t.Errorf("next month: %d, want 202", s)
	}
}

func TestRecipeDailyLimit(t *testing.T) {
	c, _, _, _, _ := recipeSetup(t)
	write := func() int {
		s, _ := c.do("POST", "/recipes/write", map[string]any{"text": "1 cup oats"})
		return s
	}
	for i := range 10 {
		if s := write(); s != 202 {
			t.Fatalf("recipe %d: %d, want 202", i+1, s)
		}
	}
	if s := write(); s != 429 {
		t.Errorf("11th recipe: %d, want 429", s)
	}
}

func TestRecipeImportSameReelAtOnce(t *testing.T) {
	c, _, _, _, _ := recipeSetup(t)
	importReel := func(name string) int {
		s, _ := c.do("POST", "/recipes/import", map[string]any{"url": "https://www.instagram.com/reel/" + name + "/"})
		return s
	}
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() {
			if s := importReel("sameReel1"); s != 202 {
				t.Errorf("same reel: %d, want 202", s)
			}
		})
	}
	wg.Wait()
	// Only one of the five was used.
	for i := range 4 {
		if s := importReel(fmt.Sprintf("another%d", i)); s != 202 {
			t.Fatalf("import %d: %d, want 202", i+2, s)
		}
	}
	if s := importReel("oneTooMany"); s != 429 {
		t.Errorf("6th import: %d, want 429", s)
	}
}
