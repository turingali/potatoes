package api_test

import "testing"

func TestSavedMealRename(t *testing.T) {
	srv := setup(t, false)
	c := &client{t: t, srv: srv}
	c.signIn("google:sam-sub:sam@example.com")

	body := func(name string) map[string]any {
		return map[string]any{"name": name, "items": []map[string]any{{"name": "Oats", "amount": 50, "unit": "g", "kcal": 190}}}
	}
	s, created := c.do("POST", "/saved-meals", body("Morning oats"))
	if s != 200 && s != 201 {
		t.Fatalf("create: %d %v", s, created)
	}
	id := created["id"].(string)

	s, updated := c.do("PUT", "/saved-meals/"+id, body("Big oats"))
	if s != 200 || updated["name"] != "Big oats" {
		t.Fatalf("update: %d %v", s, updated)
	}
	if _, got := c.do("GET", "/saved-meals/"+id, nil); got["name"] != "Big oats" {
		t.Errorf("get after rename: %v", got["name"])
	}
	_, list := c.do("GET", "/saved-meals", nil)
	if n := list["savedMeals"].([]any)[0].(map[string]any)["name"]; n != "Big oats" {
		t.Errorf("list after rename: %v", n)
	}
}
