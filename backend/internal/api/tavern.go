package api

// The Tavern: meals people chose to pin to a shared board, plus cook names and profiles.
// Meals are private unless pinned; dishes can also be posted here without logging them. Posts show the cook name only, never the person's email,
// real name or account photo.

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"math/rand/v2"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"potatoes/backend/internal/db/dbgen"
)

// ---- Cook names ----

var usernamePattern = regexp.MustCompile(`^[a-z][a-z0-9_]{2,19}$`)

var reservedUsernames = map[string]bool{
	"admin": true, "administrator": true, "potatoes": true, "tavern": true, "support": true,
	"help": true, "moderator": true, "mod": true, "staff": true, "system": true, "official": true,
	"me": true, "you": true, "null": true, "undefined": true, "root": true,
}

// normalizeUsername lowercases and validates; the error is a message for people.
func normalizeUsername(raw string) (string, error) {
	u := strings.ToLower(strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(raw), "@")))
	switch {
	case len(u) < 3 || len(u) > 20:
		return "", errors.New("Cook names are 3 to 20 characters.")
	case !usernamePattern.MatchString(u):
		return "", errors.New("Use letters, numbers and underscores, starting with a letter.")
	case reservedUsernames[u]:
		return "", errors.New("That cook name is reserved. Try another.")
	}
	return u, nil
}

type SetUsernameInput struct {
	Body struct {
		Username string `json:"username" minLength:"1" maxLength:"40" doc:"3–20 letters, numbers or underscores, starting with a letter. Stored lowercase."`
	}
}

func (s *Server) setUsername(ctx context.Context, in *SetUsernameInput) (*MeOutput, error) {
	name, err := normalizeUsername(in.Body.Username)
	if err != nil {
		return nil, huma.Error422UnprocessableEntity(err.Error())
	}
	u, err := s.q.SetUsername(ctx, dbgen.SetUsernameParams{ID: s.userID(ctx), Username: &name})
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return nil, huma.Error409Conflict("That cook name is taken. Try another.")
	}
	if err != nil {
		return nil, err
	}
	return &MeOutput{Body: s.toUser(u)}, nil
}

// ---- Pinning ----

type ShareMealInput struct {
	MealIDParam
	Body struct {
		Shared bool `json:"shared" doc:"true pins the meal to the Tavern; false makes it private again"`
	}
}

func (s *Server) shareMeal(ctx context.Context, in *ShareMealInput) (*MealOutput, error) {
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return nil, mealNotFound()
	}
	userID := s.userID(ctx)
	if in.Body.Shared {
		me, err := s.q.GetUserByID(ctx, userID)
		if err != nil {
			return nil, err
		}
		if me.Username == nil {
			return nil, huma.Error409Conflict("Pick a cook name before pinning meals to the Tavern.")
		}
	}
	row, err := s.q.SetMealShared(ctx, dbgen.SetMealSharedParams{ID: id, UserID: userID, Shared: in.Body.Shared})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, mealNotFound()
	}
	if err != nil {
		return nil, err
	}
	return s.mealOutput(ctx, row)
}

// ---- Posting ----

type CreatePostInput struct {
	Body struct {
		Name        string   `json:"name" minLength:"1" maxLength:"200" example:"Paneer bowl"`
		Description *string  `json:"description,omitempty" nullable:"true" maxLength:"500" doc:"Shown to everyone in the Tavern"`
		MealType    string   `json:"mealType" enum:"breakfast,lunch,dinner,snack"`
		Kcal        *int32   `json:"kcal,omitempty" nullable:"true" minimum:"0" maximum:"10000"`
		ProteinG    *float64 `json:"proteinG,omitempty" nullable:"true" minimum:"0" maximum:"1000"`
		CarbsG      *float64 `json:"carbsG,omitempty" nullable:"true" minimum:"0" maximum:"1000"`
		FatG        *float64 `json:"fatG,omitempty" nullable:"true" minimum:"0" maximum:"1000"`
		FiberG      *float64 `json:"fiberG,omitempty" nullable:"true" minimum:"0" maximum:"1000"`
	}
}

type CreatePostOutput struct{ Body TavernPost }

// createPost puts a dish on the board without adding it to the food log.
func (s *Server) createPost(ctx context.Context, in *CreatePostInput) (*CreatePostOutput, error) {
	b := in.Body
	name := strings.TrimSpace(b.Name)
	if name == "" {
		return nil, huma.Error422UnprocessableEntity("Give your dish a name.")
	}
	var description *string
	if b.Description != nil {
		if d := strings.TrimSpace(*b.Description); d != "" {
			description = &d
		}
	}
	me, err := s.q.GetUserByID(ctx, s.userID(ctx))
	if err != nil {
		return nil, err
	}
	if me.Username == nil {
		return nil, huma.Error409Conflict("Pick a cook name before posting to the Tavern.")
	}
	// Nutrition lives on items, so a dish with numbers gets one item: a serving of itself.
	var items []ItemInput
	if b.Kcal != nil || b.ProteinG != nil || b.CarbsG != nil || b.FatG != nil || b.FiberG != nil {
		items = []ItemInput{{
			Name: name, Amount: 1, Unit: "serving",
			Kcal: b.Kcal, ProteinG: b.ProteinG, CarbsG: b.CarbsG, FatG: b.FatG, FiberG: b.FiberG,
		}}
	}
	var post TavernPost
	err = s.inTx(ctx, func(q *dbgen.Queries) error {
		row, err := q.CreateTavernPost(ctx, dbgen.CreateTavernPostParams{
			UserID: me.ID, MealType: b.MealType, Name: name, Description: description,
		})
		if err != nil {
			return err
		}
		saved, err := insertMealItems(ctx, q, row.ID, items)
		if err != nil {
			return err
		}
		post = toPost(row, toMeal(row, saved), Cook{Username: *me.Username, PictureURL: me.PictureUrl}, me.ID)
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &CreatePostOutput{Body: post}, nil
}

// ---- Likes ----

type LikePostInput struct {
	MealIDParam
	Body struct {
		Liked bool `json:"liked" doc:"true likes the post; false takes the like back"`
	}
}

type LikeState struct {
	Liked     bool  `json:"liked"`
	LikeCount int64 `json:"likeCount"`
}

type LikePostOutput struct{ Body LikeState }

// likePost likes or unlikes someone else's pinned meal. Liking twice, or unliking a post
// you never liked, changes nothing.
func (s *Server) likePost(ctx context.Context, in *LikePostInput) (*LikePostOutput, error) {
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return nil, mealNotFound()
	}
	owner, err := s.q.GetTavernPostOwner(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, mealNotFound()
	}
	if err != nil {
		return nil, err
	}
	me := s.userID(ctx)
	if owner == me {
		return nil, huma.Error409Conflict("You can't like your own dish.")
	}
	if in.Body.Liked {
		err = s.q.LikeMeal(ctx, dbgen.LikeMealParams{MealID: id, UserID: me})
	} else {
		err = s.q.UnlikeMeal(ctx, dbgen.UnlikeMealParams{MealID: id, UserID: me})
	}
	if err != nil {
		return nil, err
	}
	n, err := s.q.CountMealLikes(ctx, id)
	if err != nil {
		return nil, err
	}
	return &LikePostOutput{Body: LikeState{Liked: in.Body.Liked, LikeCount: n}}, nil
}

// ---- Board ----

// Cook is how a person appears in the Tavern: their cook name and account photo (if any).
// Never their real name or email.
type Cook struct {
	Username   string  `json:"username"`
	PictureURL *string `json:"pictureUrl" doc:"Account photo (from Google); null shows the initial instead"`
}

type TavernItem struct {
	Name   string  `json:"name"`
	Amount float64 `json:"amount"`
	Unit   string  `json:"unit"`
}

// TavernPost is a pinned meal or posted dish as others see it: no note, no exact nutrition per food.
type TavernPost struct {
	ID          uuid.UUID    `json:"id" doc:"The meal's ID"`
	Cook        Cook         `json:"cook"`
	Name        string       `json:"name"`
	MealType    string       `json:"mealType" enum:"breakfast,lunch,dinner,snack"`
	EatenAt     time.Time    `json:"eatenAt"`
	SharedAt    time.Time    `json:"sharedAt"`
	Items       []TavernItem `json:"items"`
	Totals      Totals       `json:"totals"`
	Photo       *Photo       `json:"photo,omitempty"`
	Mine        bool         `json:"mine" doc:"Pinned by the signed-in user"`
	LikeCount   int64        `json:"likeCount" doc:"How many people liked this post"`
	Liked       bool         `json:"liked" doc:"The signed-in user liked this post"`
	Description *string      `json:"description" nullable:"true" doc:"What the cook wrote about it"`
	TavernOnly  bool         `json:"tavernOnly" doc:"Posted straight to the Tavern, so it isn't in the cook's food log"`
}

// toPost has no likes yet; the caller fills them in.
func toPost(row dbgen.Meal, m Meal, cook Cook, viewer uuid.UUID) TavernPost {
	items := make([]TavernItem, len(m.Items))
	for i, it := range m.Items {
		items[i] = TavernItem{Name: it.Name, Amount: it.Amount, Unit: it.Unit}
	}
	return TavernPost{
		ID: m.ID, Cook: cook, Name: m.Name, MealType: m.MealType,
		EatenAt: m.EatenAt, SharedAt: row.SharedAt.Time.UTC(), Items: items, Totals: m.Totals,
		Photo: m.Photo, Mine: row.UserID == viewer, Description: row.Description, TavernOnly: row.TavernOnly,
	}
}

type TavernPage struct {
	Posts      []TavernPost `json:"posts"`
	NextCursor *string      `json:"nextCursor,omitempty" doc:"Pass as cursor for the next page; absent on the last page"`
}

type TavernInput struct {
	Cursor string `query:"cursor" doc:"From the previous page's nextCursor"`
	Limit  int    `query:"limit" minimum:"1" maximum:"50" default:"20"`
}

type ListTavernInput struct {
	TavernInput
	Who string `query:"who" enum:"everyone,others,mine" default:"everyone" doc:"Whose dishes: everyone's, everyone's but yours, or only yours"`
}

type TavernOutput struct{ Body TavernPage }

type CookPostsInput struct {
	Username string `path:"username"`
	TavernInput
}

type CookProfile struct {
	Cook        Cook      `json:"cook"`
	PinnedCount int64     `json:"pinnedCount"`
	JoinedAt    time.Time `json:"joinedAt"`
	Mine        bool      `json:"mine"`
}

type CookProfileOutput struct{ Body CookProfile }

type CookPath struct {
	Username string `path:"username"`
}

// Cursors are opaque to clients: base64 of "<shared_at RFC3339Nano>|<id>".
func encodeCursor(at time.Time, id uuid.UUID) string {
	return base64.RawURLEncoding.EncodeToString([]byte(at.UTC().Format(time.RFC3339Nano) + "|" + id.String()))
}

func decodeCursor(c string) (time.Time, uuid.UUID, error) {
	if c == "" {
		// Before everything: the far future and the largest ID.
		return time.Date(9999, 1, 1, 0, 0, 0, 0, time.UTC), uuid.Max, nil
	}
	raw, err := base64.RawURLEncoding.DecodeString(c)
	if err != nil {
		return time.Time{}, uuid.Nil, err
	}
	at, id, ok := strings.Cut(string(raw), "|")
	if !ok {
		return time.Time{}, uuid.Nil, errors.New("bad cursor")
	}
	t, err := time.Parse(time.RFC3339Nano, at)
	if err != nil {
		return time.Time{}, uuid.Nil, err
	}
	u, err := uuid.Parse(id)
	return t, u, err
}

func (s *Server) tavernPage(ctx context.Context, in TavernInput, cookID, excludeID *uuid.UUID) (*TavernPage, error) {
	beforeAt, beforeID, err := decodeCursor(in.Cursor)
	if err != nil {
		return nil, huma.Error422UnprocessableEntity("Invalid cursor.")
	}
	limit := in.Limit
	if limit == 0 {
		limit = 20
	}
	me := s.userID(ctx)
	rows, err := s.q.ListTavern(ctx, dbgen.ListTavernParams{
		ViewerID: me, BeforeAt: beforeAt, BeforeID: beforeID, CookID: pgUUID(cookID), ExcludeID: pgUUID(excludeID), PageSize: int32(limit + 1),
	})
	if err != nil {
		return nil, err
	}
	hasMore := len(rows) > limit
	if hasMore {
		rows = rows[:limit]
	}
	meals := make([]dbgen.Meal, len(rows))
	for i, r := range rows {
		meals[i] = r.Meal
	}
	full, err := s.loadMeals(ctx, s.q, meals)
	if err != nil {
		return nil, err
	}
	page := &TavernPage{Posts: make([]TavernPost, len(rows))}
	for i, r := range rows {
		post := toPost(r.Meal, full[i], Cook{Username: *r.CookUsername, PictureURL: r.CookPictureUrl}, me)
		post.LikeCount, post.Liked = r.LikeCount, r.Liked
		page.Posts[i] = post
	}
	if hasMore {
		last := rows[len(rows)-1].Meal
		c := encodeCursor(last.SharedAt.Time, last.ID)
		page.NextCursor = &c
	}
	return page, nil
}

func (s *Server) registerTavern(api huma.API) {
	tags := []string{"Tavern"}

	huma.Register(api, huma.Operation{
		OperationID: "setUsername", Method: http.MethodPut, Path: "/me/username",
		Summary: "Choose or change your cook name", Tags: tags,
	}, s.setUsername)

	huma.Register(api, huma.Operation{
		OperationID: "shareMeal", Method: http.MethodPut, Path: "/meals/{id}/share",
		Summary: "Pin a meal to the Tavern, or make it private again", Tags: tags,
	}, s.shareMeal)

	huma.Register(api, huma.Operation{
		OperationID: "createPost", Method: http.MethodPost, Path: "/tavern",
		Summary: "Post a dish to the Tavern without logging it", Tags: tags,
		DefaultStatus: http.StatusCreated,
	}, s.createPost)

	huma.Register(api, huma.Operation{
		OperationID: "likePost", Method: http.MethodPut, Path: "/tavern/{id}/like",
		Summary: "Like someone's pinned meal, or take the like back", Tags: tags,
	}, s.likePost)

	huma.Register(api, huma.Operation{
		OperationID: "listTavern", Method: http.MethodGet, Path: "/tavern",
		Summary: "Dishes on the board, newest first", Tags: tags,
	}, func(ctx context.Context, in *ListTavernInput) (*TavernOutput, error) {
		me := s.userID(ctx)
		var only, except *uuid.UUID
		switch in.Who {
		case "mine":
			only = &me
		case "others":
			except = &me
		}
		page, err := s.tavernPage(ctx, in.TavernInput, only, except)
		if err != nil {
			return nil, err
		}
		return &TavernOutput{Body: *page}, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "getCook", Method: http.MethodGet, Path: "/cooks/{username}",
		Summary: "A cook's profile", Tags: tags,
	}, func(ctx context.Context, in *CookPath) (*CookProfileOutput, error) {
		u, err := s.cookByName(ctx, in.Username)
		if err != nil {
			return nil, err
		}
		n, err := s.q.CountSharedMeals(ctx, u.ID)
		if err != nil {
			return nil, err
		}
		return &CookProfileOutput{Body: CookProfile{
			Cook: Cook{Username: *u.Username, PictureURL: u.PictureUrl}, PinnedCount: n, JoinedAt: u.CreatedAt.UTC(), Mine: u.ID == s.userID(ctx),
		}}, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "listCookPosts", Method: http.MethodGet, Path: "/cooks/{username}/posts",
		Summary: "A cook's pinned meals, newest first", Tags: tags,
	}, func(ctx context.Context, in *CookPostsInput) (*TavernOutput, error) {
		u, err := s.cookByName(ctx, in.Username)
		if err != nil {
			return nil, err
		}
		page, err := s.tavernPage(ctx, in.TavernInput, &u.ID, nil)
		if err != nil {
			return nil, err
		}
		return &TavernOutput{Body: *page}, nil
	})
}

func (s *Server) cookByName(ctx context.Context, username string) (dbgen.User, error) {
	u, err := s.q.GetUserByUsername(ctx, strings.TrimPrefix(username, "@"))
	if errors.Is(err, pgx.ErrNoRows) {
		return dbgen.User{}, huma.Error404NotFound("No cook by that name.")
	}
	return u, err
}

func timePtr(t pgtype.Timestamptz) *time.Time {
	if !t.Valid {
		return nil
	}
	v := t.Time.UTC()
	return &v
}

// ---- Starting cook names ----

var notUsernameChars = regexp.MustCompile(`[^a-z0-9_]+`)

// usernameBase turns an email (or, failing that, a display name) into a valid cook name:
// "Ali.Faizan+food@gmail.com" -> "ali_faizan".
func usernameBase(email, name string) string {
	src := name
	if local, _, ok := strings.Cut(email, "@"); ok && local != "" {
		src, _, _ = strings.Cut(local, "+")
	}
	b := strings.Trim(notUsernameChars.ReplaceAllString(strings.ToLower(src), "_"), "_")
	if b == "" || b[0] < 'a' || b[0] > 'z' {
		b = "cook_" + b
	}
	if len(b) > 16 { // room for a "_12" suffix
		b = strings.TrimRight(b[:16], "_")
	}
	for len(b) < 3 {
		b += "_"
	}
	if reservedUsernames[b] {
		b += "_cook"
	}
	return b
}

// ensureUsername gives a user without a cook name one based on their email, adding a number
// if it's taken. People can change it later.
func (s *Server) ensureUsername(ctx context.Context, u dbgen.User) (dbgen.User, error) {
	if u.Username != nil {
		return u, nil
	}
	email := ""
	if u.Email != nil {
		email = *u.Email
	}
	name := ""
	if u.Name != nil {
		name = *u.Name
	}
	base := usernameBase(email, name)
	for i := 1; i <= 50; i++ {
		candidate := base
		if i > 1 {
			candidate = fmt.Sprintf("%s_%d", base, i)
		}
		if i > 20 { // very common names: fall back to random digits
			candidate = fmt.Sprintf("%s_%d", base, 1000+rand.IntN(9000))
		}
		updated, err := s.q.SetUsernameIfMissing(ctx, dbgen.SetUsernameIfMissingParams{ID: u.ID, Username: &candidate})
		var pgErr *pgconn.PgError
		switch {
		case err == nil:
			return updated, nil
		case errors.Is(err, pgx.ErrNoRows):
			return s.q.GetUserByID(ctx, u.ID) // someone set it meanwhile
		case errors.As(err, &pgErr) && pgErr.Code == "23505":
			continue // taken
		default:
			return u, err
		}
	}
	return u, errors.New("couldn't find a free cook name")
}
