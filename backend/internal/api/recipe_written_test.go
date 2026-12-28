package api_test

import (
	"bytes"
	"encoding/json"
	"image"
	"image/jpeg"
	"io"
	"mime/multipart"
	"net/http"
	"strings"
	"testing"

	"potatoes/backend/internal/api"
)

func pulaoDraft() *api.RecipeDraft {
	given := api.DraftIngredient{RecipeIngredientInput: api.RecipeIngredientInput{ItemInput: api.ItemInput{
		Name: "Basmati rice", Amount: 1.5, Unit: "cup", Kcal: ptr[int32](1000), ProteinG: ptr(20.0), CarbsG: ptr(220.0), FatG: ptr(2.0), FiberG: ptr(4.0)}}}
	guessed := api.DraftIngredient{Guessed: true, RecipeIngredientInput: api.RecipeIngredientInput{ItemInput: api.ItemInput{
		Name: "Peas (matar)", Amount: 0.5, Unit: "cup", Kcal: ptr[int32](60), ProteinG: ptr(4.0), CarbsG: ptr(10.0), FatG: ptr(0.0), FiberG: ptr(4.0)}}}
	salt := api.DraftIngredient{Guessed: true, RecipeIngredientInput: api.RecipeIngredientInput{ToTaste: true, ItemInput: api.ItemInput{
		Name: "Salt", Amount: 1, Unit: "tsp", Kcal: ptr[int32](0)}}}
	return &api.RecipeDraft{
		IsRecipe: true, Title: "Mum's <Peas> Pulao", Servings: 2, CoverFrame: -1,
		Ingredients: []api.DraftIngredient{given, guessed, salt},
		Steps:       []string{"Fry the jeera.", "Add everything & cook for 2 whistles."},
	}
}

// writeRecipe writes one and waits for it.
func writeRecipe(t *testing.T, c *client, server *api.Server) string {
	t.Helper()
	s, r := c.do("POST", "/recipes/write", map[string]any{"text": " 1.5 cups rice, handful of peas "})
	if s != 202 || r["status"] != "processing" || r["written"] != true || r["text"] != "1.5 cups rice, handful of peas" {
		t.Fatalf("write: %d %v", s, r)
	}
	runImporter(t, server)
	return r["id"].(string)
}

func (c *client) uploadRecipePhoto(id string, w, h int) (int, map[string]any) {
	c.t.Helper()
	var pic, body bytes.Buffer
	_ = jpeg.Encode(&pic, image.NewRGBA(image.Rect(0, 0, w, h)), nil)
	mw := multipart.NewWriter(&body)
	part, _ := mw.CreatePart(map[string][]string{
		"Content-Disposition": {`form-data; name="photo"; filename="p.jpg"`}, "Content-Type": {"image/jpeg"},
	})
	_, _ = part.Write(pic.Bytes())
	_ = mw.Close()
	req, _ := http.NewRequest("PUT", c.srv.URL+"/recipes/"+id+"/photo", &body)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	req.Header.Set("Authorization", "Bearer "+c.token)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		c.t.Fatal(err)
	}
	defer res.Body.Close()
	var out map[string]any
	_ = json.NewDecoder(res.Body).Decode(&out)
	return res.StatusCode, out
}

// open fetches a page the way someone without an account does.
func open(t *testing.T, url string) (*http.Response, string) {
	t.Helper()
	noRedirect := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := noRedirect.Get(url)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(res.Body)
	return res, string(body)
}

func TestWriteRecipe(t *testing.T) {
	c, server, media, drafter, _ := recipeSetup(t)
	drafter.draft = pulaoDraft()
	id := writeRecipe(t, c, server)
	if drafter.text != "1.5 cups rice, handful of peas" || len(media.got) != 0 {
		t.Errorf("drafter got %q, media service was asked %d times", drafter.text, len(media.got))
	}

	_, got := c.do("GET", "/recipes/"+id, nil)
	ings := got["ingredients"].([]any)
	flags := func(i int) [2]any { m := ings[i].(map[string]any); return [2]any{m["toTaste"], m["guessed"]} }
	if got["status"] != "ready" || flags(0) != [2]any{false, false} || flags(1) != [2]any{false, true} || flags(2) != [2]any{true, false} {
		t.Fatalf("recipe: %v", got)
	}
	if _, list := c.do("GET", "/recipes", nil); list["recipes"].([]any)[0].(map[string]any)["written"] != true {
		t.Errorf("list: %v", list)
	}

	t.Run("checking it clears the guesses and keeps to taste", func(t *testing.T) {
		salt := item("Salt", 1, "tsp", 0, 0, 0, 0)
		salt["toTaste"] = true
		_, ed := c.do("PUT", "/recipes/"+id, map[string]any{
			"title": "Pulao", "servings": 2, "steps": []string{"Cook."},
			"ingredients": []map[string]any{item("Peas", 0.5, "cup", 60, 4, 10, 0), salt},
		})
		ings = ed["ingredients"].([]any)
		if flags(0) != [2]any{false, false} || flags(1) != [2]any{true, false} {
			t.Errorf("after checking: %v", ings)
		}
	})

	t.Run("blank text is refused", func(t *testing.T) {
		if s, _ := c.do("POST", "/recipes/write", map[string]any{"text": "  \n "}); s != 422 {
			t.Errorf("status %d", s)
		}
	})
}

func TestRewriteRecipe(t *testing.T) {
	c, server, _, drafter, _ := recipeSetup(t)
	drafter.draft = &api.RecipeDraft{IsRecipe: false}
	id := writeRecipe(t, c, server)
	if _, got := c.do("GET", "/recipes/"+id, nil); got["failure"] != "not_recipe" || got["text"] == nil {
		t.Fatalf("got %v", got)
	}
	drafter.draft = pulaoDraft()
	if s, r := c.do("PUT", "/recipes/"+id+"/text", map[string]any{"text": "rice and peas"}); s != 202 || r["text"] != "rice and peas" {
		t.Fatalf("rewrite: %d %v", s, r)
	}
	runImporter(t, server)
	if _, got := c.do("GET", "/recipes/"+id, nil); got["status"] != "ready" {
		t.Errorf("after rewriting: %v", got)
	}
	if s, _ := c.do("PUT", "/recipes/"+id+"/text", map[string]any{"text": "again"}); s != 409 {
		t.Errorf("rewriting a finished recipe: %d, want 409", s)
	}
	if s, _ := (&client{t: t, srv: c.srv, token: otherToken(t, c)}).do("PUT", "/recipes/"+id+"/text", map[string]any{"text": "mine now"}); s != 404 {
		t.Errorf("someone else rewriting it: %d, want 404", s)
	}
}

func otherToken(t *testing.T, c *client) string {
	t.Helper()
	other := &client{t: t, srv: c.srv}
	other.signIn("google:nosy-sub:nosy@example.com")
	return other.token
}

func TestRecipePhoto(t *testing.T) {
	c, server, _, drafter, store := recipeSetup(t)
	drafter.draft = pulaoDraft()
	id := writeRecipe(t, c, server)

	s, r := c.uploadRecipePhoto(id, 900, 1200)
	if s != 200 || r["cover"] == nil || len(store.files) != 2 {
		t.Fatalf("photo: %d %v, %d files", s, r, len(store.files))
	}
	for key, data := range store.files {
		cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
		if err != nil {
			t.Fatal(err)
		}
		if strings.HasSuffix(key, "-preview.jpg") && (cfg.Width != 1200 || cfg.Height != 630) {
			t.Errorf("preview is %dx%d", cfg.Width, cfg.Height)
		}
	}
	first := r["cover"].(map[string]any)["id"]
	if _, r = c.uploadRecipePhoto(id, 60, 20); r["cover"].(map[string]any)["id"] == first || len(store.files) != 2 {
		t.Errorf("replacing should leave only the new photo: %d files", len(store.files))
	}
	if s, r = c.do("DELETE", "/recipes/"+id+"/photo", nil); s != 200 || r["cover"] != nil || len(store.files) != 0 {
		t.Errorf("remove: %d %v, %d files", s, r["cover"], len(store.files))
	}
	c.uploadRecipePhoto(id, 60, 40)
	if s, _ = c.do("DELETE", "/recipes/"+id, nil); s != 204 || len(store.files) != 0 {
		t.Errorf("deleting the recipe: %d, %d files left", s, len(store.files))
	}
}

func TestShareRecipe(t *testing.T) {
	c, server, _, drafter, _ := recipeSetup(t)
	drafter.draft = pulaoDraft()
	id := writeRecipe(t, c, server)
	c.uploadRecipePhoto(id, 60, 40)
	share := func(on bool) any {
		t.Helper()
		s, r := c.do("PUT", "/recipes/"+id+"/share", map[string]any{"shared": on})
		if s != 200 {
			t.Fatalf("share: %d %v", s, r)
		}
		return r["shareUrl"]
	}

	if _, r := c.do("GET", "/recipes/"+id, nil); r["shareUrl"] != nil {
		t.Fatalf("shared before anyone asked: %v", r["shareUrl"])
	}
	link, _ := share(true).(string)
	path := link[strings.Index(link, "/r/"):]
	if !strings.HasPrefix(path, "/r/mums-peas-pulao-") {
		t.Fatalf("link: %q", link)
	}

	res, page := open(t, c.srv.URL+path)
	if res.StatusCode != 200 || res.Header.Get("X-Robots-Tag") != "noindex" {
		t.Fatalf("page: %d %v", res.StatusCode, res.Header)
	}
	for _, want := range []string{
		"<h1>Mum&#39;s &lt;Peas&gt; Pulao</h1>", "1½ cups", "½ cup", "to taste", "Add everything &amp; cook for 2 whistles.",
		`content="3 ingredients · 530 kcal · by @`, "/preview.jpg?v=",
	} {
		if !strings.Contains(page, want) {
			t.Errorf("page is missing %q", want)
		}
	}
	for _, secret := range []string{"rita@example.com", "handful of peas"} {
		if strings.Contains(page, secret) {
			t.Errorf("page shows %q", secret)
		}
	}
	for _, file := range []string{"/photo", "/preview.jpg"} {
		if res, _ := open(t, c.srv.URL+path+file); res.StatusCode != 302 || !strings.HasPrefix(res.Header.Get("Location"), "https://files.example/recipes/") {
			t.Errorf("%s: %d %s", file, res.StatusCode, res.Header.Get("Location"))
		}
	}

	t.Run("an old name still opens it", func(t *testing.T) {
		code := path[strings.LastIndex(path, "-")+1:]
		if res, _ := open(t, c.srv.URL+"/r/another-name-"+code); res.StatusCode != 200 {
			t.Errorf("status %d", res.StatusCode)
		}
	})

	t.Run("turning it off closes the page and photos, and on again keeps the link", func(t *testing.T) {
		if got := share(false); got != nil {
			t.Errorf("link while off: %v", got)
		}
		for _, p := range []string{"", "/photo", "/preview.jpg"} {
			if res, body := open(t, c.srv.URL+path+p); res.StatusCode != 404 || strings.Contains(body, "Pulao") {
				t.Errorf("%q while off: %d", p, res.StatusCode)
			}
		}
		if got := share(true); got != link {
			t.Errorf("link changed: %v", got)
		}
	})

	t.Run("only its owner can share it", func(t *testing.T) {
		other := &client{t: t, srv: c.srv, token: otherToken(t, c)}
		if s, _ := other.do("PUT", "/recipes/"+id+"/share", map[string]any{"shared": true}); s != 404 {
			t.Errorf("status %d", s)
		}
	})

	t.Run("a recipe from a reel can't be shared or given a photo", func(t *testing.T) {
		_, r := c.do("POST", "/recipes/import", map[string]any{"url": "https://www.instagram.com/reel/NotMine123/"})
		runImporter(t, server)
		reel := r["id"].(string)
		if s, _ := c.do("PUT", "/recipes/"+reel+"/share", map[string]any{"shared": true}); s != 409 {
			t.Errorf("share: %d, want 409", s)
		}
		if s, _ := c.uploadRecipePhoto(reel, 60, 40); s != 409 {
			t.Errorf("photo: %d, want 409", s)
		}
	})

	t.Run("fonts and pictures load, nothing else does", func(t *testing.T) {
		for file, want := range map[string]int{"Hand.woff2": 200, "pot.png": 200, "recipe.html": 404, "foods.json": 404, "nope.png": 404} {
			if res, _ := open(t, c.srv.URL+"/r/_/"+file); res.StatusCode != want {
				t.Errorf("%s: %d, want %d", file, res.StatusCode, want)
			}
		}
	})
}
