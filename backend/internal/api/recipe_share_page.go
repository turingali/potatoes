package api

import (
	"bytes"
	"crypto/rand"
	"embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"html/template"
	"log/slog"
	"math"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"potatoes/backend/internal/db/dbgen"
)

// The web page of a shared recipe: /r/{name-code}, open to anyone with the link and no app or
// sign-in needed. It shows the cook name only, never the person's email or real name.

//go:embed share_page
var sharePageFS embed.FS

var sharePage = template.Must(template.New("recipe.html").ParseFS(sharePageFS, "share_page/recipe.html"))

// foodPictures picks an ingredient's picture the way the app does. The file is made by
// scripts/make-share-art.ts from the app's own rules.
type foodPictures struct {
	rules   []foodRule
	sprites map[string]template.URL
}

type foodRule struct {
	sprite string
	words  *regexp.Regexp
}

var foods = loadFoods()

func loadFoods() foodPictures {
	raw, err := sharePageFS.ReadFile("share_page/foods.json")
	if err != nil {
		panic(err)
	}
	var file struct {
		Rules   [][2]string             `json:"rules"`
		Sprites map[string]template.URL `json:"sprites"`
	}
	if err := json.Unmarshal(raw, &file); err != nil {
		panic(err)
	}
	f := foodPictures{sprites: file.Sprites}
	for _, r := range file.Rules {
		f.rules = append(f.rules, foodRule{r[0], regexp.MustCompile(`\b(?:` + r[1] + `)(?:[^a-z]|$)`)})
	}
	return f
}

func (f foodPictures) picture(name string) template.URL {
	name = strings.ToLower(name)
	for _, r := range f.rules {
		if r.words.MatchString(name) {
			return f.sprites[r.sprite]
		}
	}
	return f.sprites["bowl"]
}

func (s *Server) registerSharedRecipes(mux *http.ServeMux) {
	mux.HandleFunc("GET /r/{slug}", s.sharedRecipe)
	mux.HandleFunc("GET /r/{slug}/{file}", s.sharedFile)
}

var notSlug = regexp.MustCompile(`[^a-z0-9]+`)

// sharePath is a recipe's address: its name for people, then the code that finds it.
func sharePath(title, code string) string {
	name := strings.NewReplacer("'", "", "’", "").Replace(strings.ToLower(title))
	name = strings.Trim(notSlug.ReplaceAllString(name, "-"), "-")
	if len(name) > 50 {
		name = strings.Trim(name[:50], "-")
	}
	if name == "" {
		return "/r/" + code
	}
	return "/r/" + name + "-" + code
}

// findShared looks a recipe up by the code after the last dash, so renaming it doesn't break links.
func (s *Server) findShared(r *http.Request) (dbgen.GetSharedRecipeRow, error) {
	slug := r.PathValue("slug")
	code := slug[strings.LastIndexByte(slug, '-')+1:]
	return s.q.GetSharedRecipe(r.Context(), &code)
}

type sharedIngredient struct {
	Name    string
	Picture template.URL
	Text    string
	// Amount and Unit let the page change the servings; Amount is 0 when it's to taste.
	Amount float64
	Unit   string
}

type sharedMacro struct {
	Name  string
	Key   string
	Grams string
	// Energy is this macro's share of the bar.
	Energy float64
}

type sharedPage struct {
	Nonce string
	// Home is the page at the bare address, about the app itself.
	Home        bool
	Found       bool
	Title       string
	Cook        string
	Summary     string
	URL         string
	Preview     string
	Photo       string
	PhotoWidth  int32
	PhotoHeight int32
	Servings    float64
	Kcal        string
	Macros      []sharedMacro
	Ingredients []sharedIngredient
	Steps       []string
}

func (s *Server) sharedRecipe(w http.ResponseWriter, r *http.Request) {
	page := sharedPage{Nonce: shareHeaders(w)}
	row, err := s.findShared(r)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		renderShared(w, http.StatusNotFound, page)
		return
	case err == nil:
		err = s.fillShared(r, row, &page)
	}
	if err != nil {
		slog.Error("shared recipe", "err", err)
		http.Error(w, "Couldn’t open this recipe right now. Try again in a moment.", http.StatusInternalServerError)
		return
	}
	renderShared(w, http.StatusOK, page)
}

func (s *Server) fillShared(r *http.Request, row dbgen.GetSharedRecipeRow, page *sharedPage) error {
	recipe := row.Recipe
	ingredients, err := s.q.ListRecipeIngredients(r.Context(), []uuid.UUID{recipe.ID})
	if err != nil {
		return err
	}
	path := sharePath(recipe.Title, *recipe.ShareCode)
	page.Found, page.Title, page.Steps, page.Servings = true, recipe.Title, recipe.Steps, recipe.Servings
	page.URL, page.Preview = s.shareURL+path, s.shareURL+"/r/_/no-photo.png"
	if row.Username != nil {
		page.Cook = "@" + *row.Username
	}
	if row.StorageKey != nil && s.photos != nil {
		// The photo's ID keeps a chat app from showing the old picture after it's changed.
		version := "?v=" + uuid.UUID(row.PhotoID.Bytes).String()
		page.Photo = path + "/photo" + version
		page.PhotoWidth, page.PhotoHeight = deref32(row.Width), deref32(row.Height)
		page.Preview = s.shareURL + path + "/preview.jpg" + version
	}

	items := make([]Item, len(ingredients))
	for i, it := range ingredients {
		items[i] = Item{it.ID, it.Name, it.Amount, it.Unit, it.Kcal, it.ProteinG, it.CarbsG, it.FatG, it.FiberG}
		line := sharedIngredient{Name: it.Name, Picture: foods.picture(it.Name), Text: "to taste"}
		if !it.ToTaste {
			line.Amount, line.Unit, line.Text = it.Amount, it.Unit, formatAmount(it.Amount, it.Unit)
		}
		page.Ingredients = append(page.Ingredients, line)
	}
	summary := []string{plural(len(items), "ingredient")}
	if t := totalsOf(items); t.ItemsMissingKcal < len(items) {
		per := recipe.Servings
		page.Kcal = strconv.Itoa(int(math.Round(float64(t.Kcal) / per)))
		grams := func(name, key string, g, kcalPerGram float64) {
			page.Macros = append(page.Macros, sharedMacro{name, key, strconv.Itoa(int(math.Round(g / per))), math.Round(g * kcalPerGram)})
		}
		grams("Protein", "protein", t.ProteinG, 4)
		grams("Carbs", "carbs", t.CarbsG, 4)
		grams("Fat", "fat", t.FatG, 9)
		grams("Fiber", "fiber", t.FiberG, 0)
		summary = append(summary, page.Kcal+" kcal")
	}
	if page.Cook != "" {
		summary = append(summary, "by "+page.Cook)
	}
	page.Summary = strings.Join(summary, " · ")
	return nil
}

func plural(n int, word string) string {
	if n != 1 {
		word += "s"
	}
	return fmt.Sprintf("%d %s", n, word)
}

var fractions = []struct {
	value float64
	text  string
}{
	{0, ""}, {1.0 / 8, "⅛"}, {1.0 / 4, "¼"}, {1.0 / 3, "⅓"}, {3.0 / 8, "⅜"}, {1.0 / 2, "½"},
	{5.0 / 8, "⅝"}, {2.0 / 3, "⅔"}, {3.0 / 4, "¾"}, {7.0 / 8, "⅞"}, {1, ""},
}

// formatAmount writes an amount the way recipes do: "1½ cups", "2" (onions), "250 g". The page's
// script does the same when the servings change.
func formatAmount(amount float64, unit string) string {
	if unit == "g" || unit == "ml" {
		step := 1.0
		if amount < 10 {
			step = 10
		}
		return strconv.FormatFloat(math.Round(amount*step)/step, 'f', -1, 64) + " " + unit
	}
	// The nearest fraction you'd find on a measuring cup.
	whole, rest := math.Modf(amount)
	nearest := fractions[0]
	for _, f := range fractions {
		if math.Abs(rest-f.value) < math.Abs(rest-nearest.value) {
			nearest = f
		}
	}
	if nearest.value == 1 {
		whole++
	}
	n := nearest.text
	if whole > 0 {
		n = strconv.Itoa(int(whole)) + n
	}
	if n == "" { // less than a pinch
		n = "⅛"
	}
	switch unit {
	case "piece":
		return n
	case "cup", "scoop", "serving":
		if amount > 1 && n != "1" {
			unit += "s"
		}
	}
	return n + " " + unit
}

// sharedFile is one of a recipe's pictures, or something every page uses (under /r/_/).
func (s *Server) sharedFile(w http.ResponseWriter, r *http.Request) {
	switch file := r.PathValue("file"); {
	case r.PathValue("slug") == "_":
		sharedAsset(w, r)
	case file == "photo":
		s.redirectToPhoto(w, r, func(row dbgen.GetSharedRecipeRow) *string { return row.StorageKey })
	case file == "preview.jpg":
		s.redirectToPhoto(w, r, func(row dbgen.GetSharedRecipeRow) *string { return row.PreviewKey })
	default:
		http.NotFound(w, r)
	}
}

// redirectToPhoto sends the browser to a short-lived link, so photos stop opening from here once
// sharing is turned off.
func (s *Server) redirectToPhoto(w http.ResponseWriter, r *http.Request, pick func(dbgen.GetSharedRecipeRow) *string) {
	w.Header().Set("Cache-Control", "no-store")
	row, err := s.findShared(r)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		slog.Error("shared photo", "err", err)
		http.Error(w, "Try again in a moment.", http.StatusInternalServerError)
		return
	}
	key := pick(row)
	if err != nil || key == nil || s.photos == nil {
		http.NotFound(w, r)
		return
	}
	link, err := s.photos.SignedURL(r.Context(), *key, 10*time.Minute)
	if err != nil {
		slog.Error("shared photo", "err", err)
		http.Error(w, "Try again in a moment.", http.StatusInternalServerError)
		return
	}
	http.Redirect(w, r, link, http.StatusFound)
}

// sharedAsset serves the page's fonts and pictures.
func sharedAsset(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("file")
	types := map[string]string{"woff2": "font/woff2", "png": "image/png"}
	_, ext, _ := strings.Cut(name, ".")
	data, err := sharePageFS.ReadFile("share_page/" + name)
	if types[ext] == "" || err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", types[ext])
	w.Header().Set("Cache-Control", "public, max-age=604800")
	_, _ = w.Write(data)
}

// shareHeaders returns the nonce the page's own style and script need.
func shareHeaders(w http.ResponseWriter) string {
	raw := make([]byte, 16)
	_, _ = rand.Read(raw)
	nonce := base64.StdEncoding.EncodeToString(raw)
	h := w.Header()
	h.Set("Content-Security-Policy", strings.Join([]string{
		"default-src 'none'",
		"style-src 'nonce-" + nonce + "'",
		"script-src 'nonce-" + nonce + "'",
		"font-src 'self'",
		"img-src 'self' data: https:", // photos redirect to storage
		"frame-ancestors 'none'",
		"base-uri 'none'",
		"form-action 'none'",
	}, "; "))
	h.Set("Cache-Control", "no-store")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("X-Content-Type-Options", "nosniff")
	// Only for people with the link, so search engines shouldn't list it.
	h.Set("X-Robots-Tag", "noindex")
	h.Set("Content-Type", "text/html; charset=utf-8")
	return nonce
}

func renderShared(w http.ResponseWriter, status int, page sharedPage) {
	var buf bytes.Buffer
	if err := sharePage.Execute(&buf, page); err != nil {
		slog.Error("render shared recipe", "err", err)
		http.Error(w, "Couldn’t open this recipe right now. Try again in a moment.", http.StatusInternalServerError)
		return
	}
	w.WriteHeader(status)
	_, _ = w.Write(buf.Bytes())
}
