package api_test

import (
	"encoding/json"
	"net/url"
	"strings"
	"testing"
	"time"
)

func TestTavern(t *testing.T) {
	srv := setup(t, false)
	alice := &client{t: t, srv: srv}
	alice.signIn("google:alice:alice@example.com")
	bob := &client{t: t, srv: srv}
	bob.signIn("google:bob:bob@example.com")

	withNote := meal("Paneer bowl")
	withNote["note"] = "ate this at home on the balcony"
	_, m := alice.do("POST", "/meals", withNote)
	mealID := m["id"].(string)
	if m["sharedAt"] != nil {
		t.Fatalf("new meal is shared: %v", m["sharedAt"])
	}

	t.Run("cook names", func(t *testing.T) {
		for _, bad := range []string{"ab", "1chef", "has space", "admin", strings.Repeat("a", 21)} {
			if s, _ := alice.do("PUT", "/me/username", map[string]string{"username": bad}); s != 422 {
				t.Errorf("%q: %d, want 422", bad, s)
			}
		}
		if _, me := alice.do("GET", "/me", nil); me["username"] != "alice" {
			t.Errorf("starting cook name = %v, want alice (from the email)", me["username"])
		}
		twin := &client{t: t, srv: srv}
		if u := twin.signIn("google:alice2:Alice@elsewhere.org"); u["username"] != "alice_2" {
			t.Errorf("second alice got %v, want alice_2", u["username"])
		}
		s, u := alice.do("PUT", "/me/username", map[string]string{"username": "@Chef_Alice"})
		if s != 200 || u["username"] != "chef_alice" {
			t.Fatalf("set: %d %v", s, u)
		}
		if s, _ := bob.do("PUT", "/me/username", map[string]string{"username": "CHEF_alice"}); s != 409 {
			t.Errorf("taken (other case): %d, want 409", s)
		}
		bob.do("PUT", "/me/username", map[string]string{"username": "bob_bakes"})
		if _, me := alice.do("GET", "/me", nil); me["username"] != "chef_alice" {
			t.Errorf("/me = %v", me)
		}
	})

	t.Run("only the owner can pin", func(t *testing.T) {
		if s, _ := bob.do("PUT", "/meals/"+mealID+"/share", map[string]bool{"shared": true}); s != 404 {
			t.Errorf("bob pins alice's meal: %d, want 404", s)
		}
	})

	t.Run("pinned meals show to others without private details", func(t *testing.T) {
		if _, board := bob.do("GET", "/tavern", nil); len(board["posts"].([]any)) != 0 {
			t.Fatalf("board not empty before pinning: %v", board)
		}
		s, m := alice.do("PUT", "/meals/"+mealID+"/share", map[string]bool{"shared": true})
		if s != 200 || m["sharedAt"] == nil {
			t.Fatalf("pin: %d %v", s, m)
		}
		_, board := bob.do("GET", "/tavern", nil)
		posts := board["posts"].([]any)
		if len(posts) != 1 {
			t.Fatalf("posts = %v", posts)
		}
		p := posts[0].(map[string]any)
		if p["cook"].(map[string]any)["pictureUrl"] == nil {
			t.Errorf("post has no cook picture: %v", p["cook"])
		}
		if p["cook"].(map[string]any)["username"] != "chef_alice" || p["mine"] != false || p["name"] != "Paneer bowl" {
			t.Errorf("post = %v", p)
		}
		raw, _ := json.Marshal(board)
		for _, secret := range []string{"alice@example.com", "balcony", "Test alice"} {
			if strings.Contains(string(raw), secret) {
				t.Errorf("board leaks %q: %s", secret, raw)
			}
		}
		if _, mine := alice.do("GET", "/tavern", nil); mine["posts"].([]any)[0].(map[string]any)["mine"] != true {
			t.Error("alice's own post isn't marked mine")
		}
	})

	t.Run("unpinning removes it", func(t *testing.T) {
		alice.do("PUT", "/meals/"+mealID+"/share", map[string]bool{"shared": false})
		if _, board := bob.do("GET", "/tavern", nil); len(board["posts"].([]any)) != 0 {
			t.Errorf("still on the board: %v", board)
		}
	})

	t.Run("pages through everything once", func(t *testing.T) {
		for i := 0; i < 5; i++ {
			_, m := bob.do("POST", "/meals", meal("Loaf"))
			bob.do("PUT", "/meals/"+m["id"].(string)+"/share", map[string]bool{"shared": true})
		}
		seen := map[string]bool{}
		cursor := ""
		for pages := 0; pages < 10; pages++ {
			_, page := alice.do("GET", "/tavern?limit=2&cursor="+url.QueryEscape(cursor), nil)
			for _, p := range page["posts"].([]any) {
				id := p.(map[string]any)["id"].(string)
				if seen[id] {
					t.Fatalf("duplicate post %s", id)
				}
				seen[id] = true
			}
			next, ok := page["nextCursor"].(string)
			if !ok {
				break
			}
			cursor = next
		}
		if len(seen) != 5 {
			t.Errorf("saw %d posts, want 5", len(seen))
		}
		if s, _ := alice.do("GET", "/tavern?cursor=nonsense!", nil); s != 422 {
			t.Errorf("bad cursor: %d, want 422", s)
		}
	})

	t.Run("likes", func(t *testing.T) {
		carol := &client{t: t, srv: srv}
		carol.signIn("google:carol:carol@example.com")
		like := func(c *client, id string, liked bool) (int, map[string]any) {
			return c.do("PUT", "/tavern/"+id+"/like", map[string]bool{"liked": liked})
		}
		// alice's meal isn't pinned right now (unpinned above).
		if s, _ := like(bob, mealID, true); s != 404 {
			t.Errorf("like an unpinned meal: %d, want 404", s)
		}
		_, page := alice.do("GET", "/cooks/bob_bakes/posts?limit=1", nil)
		post := page["posts"].([]any)[0].(map[string]any)
		loaf := post["id"].(string)
		if post["likeCount"] != float64(0) || post["liked"] != false {
			t.Fatalf("new post likes = %v / %v", post["likeCount"], post["liked"])
		}
		if s, _ := like(bob, loaf, true); s != 409 {
			t.Errorf("bob likes his own post: %d, want 409", s)
		}
		for range 2 { // liking twice counts once
			if s, out := like(alice, loaf, true); s != 200 || out["liked"] != true || out["likeCount"] != float64(1) {
				t.Errorf("alice likes: %d %v", s, out)
			}
		}
		if _, out := like(carol, loaf, true); out["likeCount"] != float64(2) {
			t.Errorf("carol likes: %v", out)
		}
		postFor := func(c *client) map[string]any {
			_, board := c.do("GET", "/tavern", nil)
			for _, p := range board["posts"].([]any) {
				if p.(map[string]any)["id"] == loaf {
					return p.(map[string]any)
				}
			}
			t.Fatalf("liked post not on the board")
			return nil
		}
		if p := postFor(bob); p["likeCount"] != float64(2) || p["liked"] != false {
			t.Errorf("bob sees %v / %v, want 2 / false", p["likeCount"], p["liked"])
		}
		if s, out := like(alice, loaf, false); s != 200 || out["liked"] != false || out["likeCount"] != float64(1) {
			t.Errorf("alice unlikes: %d %v", s, out)
		}
		if p := postFor(alice); p["likeCount"] != float64(1) || p["liked"] != false {
			t.Errorf("alice sees %v / %v after unliking, want 1 / false", p["likeCount"], p["liked"])
		}
		if p := postFor(carol); p["liked"] != true {
			t.Errorf("carol's like isn't marked: %v", p["liked"])
		}
	})

	t.Run("posting a dish", func(t *testing.T) {
		dana := &client{t: t, srv: srv}
		dana.signIn("google:dana:dana@example.com")
		for _, name := range []string{"", "   "} {
			if s, _ := dana.do("POST", "/tavern", map[string]any{"name": name, "mealType": "lunch"}); s != 422 {
				t.Errorf("name %q: %d, want 422", name, s)
			}
		}
		s, plain := dana.do("POST", "/tavern", map[string]any{"name": " Toast ", "mealType": "snack"})
		if s != 201 || plain["name"] != "Toast" || plain["description"] != nil || plain["tavernOnly"] != true || plain["mine"] != true {
			t.Fatalf("name only: %d %v", s, plain)
		}
		s, full := dana.do("POST", "/tavern", map[string]any{
			"name": "Dal", "mealType": "dinner", "description": "Slow cooked", "kcal": 320, "proteinG": 18,
		})
		if s != 201 || full["description"] != "Slow cooked" || full["totals"].(map[string]any)["kcal"] != float64(320) {
			t.Fatalf("with everything: %d %v", s, full)
		}
		dalID := full["id"].(string)

		names := func(c *client, who string) string {
			_, page := c.do("GET", "/tavern?limit=50&who="+who, nil)
			var out []string
			for _, p := range page["posts"].([]any) {
				out = append(out, p.(map[string]any)["name"].(string))
			}
			return strings.Join(out, ",")
		}
		if got := names(dana, "mine"); got != "Dal,Toast" {
			t.Errorf("dana's own = %q", got)
		}
		if got := names(dana, "others"); strings.Contains(got, "Dal") || !strings.Contains(got, "Loaf") {
			t.Errorf("others, for dana = %q", got)
		}
		if got := names(bob, "others"); !strings.HasPrefix(got, "Dal,Toast") || strings.Contains(got, "Loaf") {
			t.Errorf("others, for bob = %q", got)
		}

		now := time.Now().UTC()
		day := "/meals?from=" + now.Add(-time.Hour).Format(time.RFC3339) + "&to=" + now.Add(time.Hour).Format(time.RFC3339)
		if _, log := dana.do("GET", day, nil); len(log["meals"].([]any)) != 0 {
			t.Errorf("a Tavern post is in the food log: %v", log)
		}
		if s, _ := dana.do("PUT", "/meals/"+dalID+"/share", map[string]bool{"shared": false}); s != 404 {
			t.Errorf("unpin a Tavern-only post: %d, want 404", s)
		}
		if s, _ := bob.do("DELETE", "/meals/"+dalID, nil); s != 404 {
			t.Errorf("bob deletes dana's post: %d, want 404", s)
		}
		if s, _ := dana.do("DELETE", "/meals/"+dalID, nil); s != 204 {
			t.Errorf("dana deletes her post: %d, want 204", s)
		}
		if got := names(dana, "mine"); got != "Toast" {
			t.Errorf("after deleting = %q", got)
		}
	})

	t.Run("cook profiles", func(t *testing.T) {
		alice.do("PUT", "/meals/"+mealID+"/share", map[string]bool{"shared": true})
		_, prof := alice.do("GET", "/cooks/bob_bakes", nil)
		if prof["pinnedCount"] != float64(5) || prof["mine"] != false {
			t.Errorf("profile = %v", prof)
		}
		_, posts := alice.do("GET", "/cooks/BOB_BAKES/posts", nil)
		for _, p := range posts["posts"].([]any) {
			if p.(map[string]any)["cook"].(map[string]any)["username"] != "bob_bakes" {
				t.Errorf("someone else's post on bob's profile: %v", p)
			}
		}
		if s, _ := alice.do("GET", "/cooks/nobody_here", nil); s != 404 {
			t.Errorf("unknown cook: %d, want 404", s)
		}
	})
}
