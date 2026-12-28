package api_test

import "testing"

func TestDailyGoals(t *testing.T) {
	srv := setup(t, false)
	alice := &client{t: t, srv: srv}
	if u := alice.signIn("google:alice:alice@example.com"); u["goals"] != nil {
		t.Fatalf("new account has goals: %v", u["goals"])
	}
	bob := &client{t: t, srv: srv}
	bob.signIn("google:bob:bob@example.com")

	body := func(kcal, protein any) map[string]any {
		return map[string]any{"kcal": kcal, "proteinG": protein, "carbsG": 210, "fatG": 70, "fiberG": 35}
	}
	for name, bad := range map[string]map[string]any{
		"too few calories": body(500, 140),
		"too many":         body(10001, 140),
		"zero protein":     body(2300, 0),
		"half a gram":      body(2300, 140.5),
		"one missing":      {"kcal": 2300, "proteinG": 140, "carbsG": 210, "fatG": 70},
	} {
		if s, _ := alice.do("PUT", "/me/goals", bad); s != 422 {
			t.Errorf("%s: %d, want 422", name, s)
		}
	}
	if _, me := alice.do("GET", "/me", nil); me["goals"] != nil {
		t.Errorf("a rejected change was saved: %v", me["goals"])
	}

	if s, u := alice.do("PUT", "/me/goals", body(2300, 140)); s != 200 {
		t.Fatalf("set: %d %v", s, u)
	}
	_, me := alice.do("GET", "/me", nil)
	goals, _ := me["goals"].(map[string]any)
	for key, want := range map[string]float64{"kcal": 2300, "proteinG": 140, "carbsG": 210, "fatG": 70, "fiberG": 35} {
		if goals[key] != want {
			t.Errorf("%s = %v, want %v", key, goals[key], want)
		}
	}
	if u := alice.signIn("google:alice:alice@example.com"); u["goals"] == nil {
		t.Error("goals are gone after signing in again")
	}
	if _, me := bob.do("GET", "/me", nil); me["goals"] != nil {
		t.Errorf("bob got alice's goals: %v", me["goals"])
	}
}
