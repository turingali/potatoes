package api_test

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/jpeg"
	"testing"
	"time"

	"potatoes/backend/internal/api"
	"potatoes/backend/internal/foodcheck"
)

type fakeChecker struct {
	err        error
	wholePhoto bool
}

func (f *fakeChecker) CheckFood(_ context.Context, jpegs [][]byte, wholePhoto bool) ([]foodcheck.Answer, error) {
	f.wholePhoto = wholePhoto
	if f.err != nil {
		return nil, f.err
	}
	return []foodcheck.Answer{{Food: true}, {Food: true, Person: true}, {SameAs: 2}}[:len(jpegs)], nil
}

func TestFoodWallOnceAMonth(t *testing.T) {
	checker := &fakeChecker{err: errors.New("down")}
	srv := setupWith(t, api.Options{VerifyGoogle: fakeGoogle, FoodChecker: checker, AdminEmails: []string{"boss@example.com"}})
	c := &client{t: t, srv: srv}
	c.signIn("google:rita-sub:rita@example.com")
	var picture bytes.Buffer
	if err := jpeg.Encode(&picture, image.NewGray(image.Rect(0, 0, 8, 8)), nil); err != nil {
		t.Fatal(err)
	}
	request := map[string]any{"cutouts": [][]byte{picture.Bytes(), picture.Bytes(), picture.Bytes()}}
	check := func(c *client) (int, map[string]any) {
		return c.do("POST", "/food-check", request)
	}
	if s, _ := check(c); s != 503 {
		t.Errorf("while the AI is down: %d, want 503", s)
	}
	checker.err = nil
	testDB(t, "DO $$ BEGIN ASSERT (SELECT count(*) FROM food_wall_looks) = 0, 'a look without answers was counted'; END $$")
	s, out := check(c)
	if s != 200 {
		t.Fatalf("first look: %d %v", s, out)
	}
	food, withPerson, sameAs := out["food"].([]any), out["withPerson"].([]any), out["sameAs"].([]any)
	if food[0] != true || food[1] != false || withPerson[1] != true || withPerson[2] != false || sameAs[2] != 2.0 {
		t.Errorf("answers: %v", out)
	}
	if checker.wholePhoto {
		t.Error("omitting wholePhoto should check cut-outs")
	}
	request["wholePhoto"] = true
	if s, out := check(c); s != 200 || !checker.wholePhoto || out["withPerson"].([]any)[1] != true {
		t.Errorf("carrying on with whole photos: %d, %v", s, out)
	}
	delete(request, "wholePhoto")

	// In the first days of a month, four days ago was the month before.
	testDB(t, "UPDATE food_wall_looks SET started_at = now() - interval '4 days'")
	if s, _ := check(c); s != 200 {
		t.Errorf("a new phone in the same month: %d, want 200", s)
	}
	testDB(t, "UPDATE food_wall_looks SET started_at = now() - interval '4 days', looks = 2")
	s, _ = check(c)
	want := 403
	if lastMonth(4) {
		want = 200
	}
	if s != want {
		t.Errorf("four days later: %d, want %d", s, want)
	}
	testDB(t, "UPDATE food_wall_looks SET started_at = now() - interval '32 days', looks = 2")
	if s, _ := check(c); s != 200 {
		t.Errorf("next month: %d, want 200", s)
	}

	boss := &client{t: t, srv: srv}
	boss.signIn("google:boss-sub:boss@example.com")
	testDB(t, "INSERT INTO food_wall_looks SELECT id, now() - interval '4 days', 2 FROM users WHERE email = 'boss@example.com'")
	if s, _ := check(boss); s != 200 {
		t.Errorf("an admin: %d, want 200", s)
	}
}

// lastMonth says whether this many days ago was in another month.
func lastMonth(days int) bool {
	now := time.Now().UTC()
	return now.AddDate(0, 0, -days).Month() != now.Month()
}
