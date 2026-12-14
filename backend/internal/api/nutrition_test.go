package api_test

import (
	"math"
	"testing"
)

// Regression tests for how nutrition is stored and added up. Numbers are always for the
// amount eaten (or per supplement dose); the server never scales or converts units.

func item(name string, amount float64, unit string, kcal any, p, c, f float64) map[string]any {
	return map[string]any{"name": name, "amount": amount, "unit": unit, "kcal": kcal, "proteinG": p, "carbsG": c, "fatG": f}
}

func num(v any) float64 {
	n, _ := v.(float64)
	return n
}

func approx(t *testing.T, what string, got any, want float64) {
	t.Helper()
	if math.Abs(num(got)-want) > 1e-6 {
		t.Errorf("%s = %v, want %v", what, got, want)
	}
}

func TestNutritionTotals(t *testing.T) {
	srv := setup(t, false)
	c := &client{t: t, srv: srv}
	c.signIn("google:nina-sub:nina@example.com")

	oatMeal := map[string]any{
		"name": "Oat Meal", "mealType": "breakfast", "eatenAt": "2026-01-01T08:00:00Z",
		"items": []map[string]any{
			item("Oats", 50, "g", 190, 6.5, 33.5, 3.5),
			item("Cow Milk", 250, "g", 168, 8, 12, 8.75),
			item("Whey", 30, "g", 130, 24, 4, 2),
		},
	}

	t.Run("a recipe's totals are the sum of its foods", func(t *testing.T) {
		s, m := c.do("POST", "/meals", oatMeal)
		if s != 201 {
			t.Fatalf("create: %d %v", s, m)
		}
		tot := m["totals"].(map[string]any)
		approx(t, "kcal", tot["kcal"], 488)
		approx(t, "protein", tot["proteinG"], 38.5)
		approx(t, "carbs", tot["carbsG"], 49.5)
		approx(t, "fat", tot["fatG"], 14.25)
		approx(t, "missing", tot["itemsMissingKcal"], 0)
		if n := len(m["items"].([]any)); n != 3 {
			t.Errorf("items = %d, want 3", n)
		}
	})

	t.Run("a food without calories is counted as missing, not as 0", func(t *testing.T) {
		s, m := c.do("POST", "/meals", map[string]any{
			"name": "Curry", "mealType": "dinner", "eatenAt": "2026-01-01T19:00:00Z",
			"items": []map[string]any{item("Curry", 1, "serving", nil, 20, 0, 0), item("Rice", 150, "g", 195, 4, 42, 0.4)},
		})
		if s != 201 {
			t.Fatalf("create: %d %v", s, m)
		}
		tot := m["totals"].(map[string]any)
		approx(t, "kcal", tot["kcal"], 195)
		approx(t, "protein", tot["proteinG"], 24)
		approx(t, "missing", tot["itemsMissingKcal"], 1)
	})

	t.Run("the same meal logged twice is two entries, each with its own foods", func(t *testing.T) {
		if s, m := c.do("POST", "/meals", oatMeal); s != 201 {
			t.Fatalf("create: %d %v", s, m)
		}
		_, list := c.do("GET", "/meals?"+day, nil)
		meals := list["meals"].([]any)
		if len(meals) != 3 {
			t.Fatalf("meals = %d, want 3", len(meals))
		}
		var kcal float64
		for _, raw := range meals {
			m := raw.(map[string]any)
			var fromItems float64
			for _, it := range m["items"].([]any) {
				fromItems += num(it.(map[string]any)["kcal"])
			}
			// Items aren't duplicated across meals, and totals match the items listed.
			approx(t, m["name"].(string)+" totals vs items", m["totals"].(map[string]any)["kcal"], fromItems)
			kcal += num(m["totals"].(map[string]any)["kcal"])
		}
		approx(t, "day kcal", kcal, 488+195+488)
	})

	t.Run("the day range includes its start and excludes its end", func(t *testing.T) {
		for _, at := range []string{"2025-12-31T23:59:59Z", "2026-01-02T00:00:00Z"} {
			m := map[string]any{"name": "Edge", "mealType": "snack", "eatenAt": at, "items": []map[string]any{item("Edge", 1, "piece", 100, 0, 25, 0)}}
			if s, out := c.do("POST", "/meals", m); s != 201 {
				t.Fatalf("create %s: %d %v", at, s, out)
			}
		}
		startOfDay := map[string]any{"name": "Midnight", "mealType": "snack", "eatenAt": "2026-01-01T00:00:00Z", "items": []map[string]any{item("Midnight", 1, "piece", 50, 0, 12, 0)}}
		if s, out := c.do("POST", "/meals", startOfDay); s != 201 {
			t.Fatalf("create: %d %v", s, out)
		}
		_, list := c.do("GET", "/meals?"+day, nil)
		for _, raw := range list["meals"].([]any) {
			if name := raw.(map[string]any)["name"]; name == "Edge" {
				t.Errorf("a meal outside the day was listed")
			}
		}
		if n := len(list["meals"].([]any)); n != 4 {
			t.Errorf("meals = %d, want 4", n)
		}
	})

	t.Run("logging from a saved meal copies its numbers exactly", func(t *testing.T) {
		s, saved := c.do("POST", "/saved-meals", map[string]any{"name": "Oat Meal", "items": oatMeal["items"]})
		if s != 201 {
			t.Fatalf("save: %d %v", s, saved)
		}
		_, logged := c.do("POST", "/meals", map[string]any{
			"name": "Oat Meal", "mealType": "breakfast", "eatenAt": "2026-01-03T08:00:00Z", "items": oatMeal["items"],
		})
		for _, k := range []string{"kcal", "proteinG", "carbsG", "fatG", "fiberG", "itemsMissingKcal"} {
			approx(t, "logged "+k, logged["totals"].(map[string]any)[k], num(saved["totals"].(map[string]any)[k]))
		}
	})

	t.Run("typo-sized values are refused", func(t *testing.T) {
		for _, it := range []map[string]any{
			item("Typo", 100, "g", 23000, 0, 0, 0),
			item("Typo", 100, "g", 100, 0, 2000, 0),
		} {
			m := map[string]any{"name": "Typo", "mealType": "snack", "eatenAt": "2026-01-01T10:00:00Z", "items": []map[string]any{it}}
			if s, _ := c.do("POST", "/meals", m); s != 422 {
				t.Errorf("status %d, want 422 for %v", s, it)
			}
		}
	})
}

func TestSupplementNutrition(t *testing.T) {
	srv := setup(t, false)
	c := &client{t: t, srv: srv}
	c.signIn("google:omar-sub:omar@example.com")

	whey := map[string]any{"category": "whey", "brand": "Avvatar", "doseAmount": 1, "doseUnit": "scoop", "kcal": 130, "proteinG": 24, "carbsG": 4, "fatG": 2}
	s, supp := c.do("POST", "/supplements", whey)
	if s != 201 {
		t.Fatalf("create: %d %v", s, supp)
	}
	id := supp["id"].(string)

	take := func(at string) map[string]any {
		t.Helper()
		s, out := c.do("POST", "/supplement-intakes", map[string]any{"supplementId": id, "takenAt": at})
		if s != 201 {
			t.Fatalf("take: %d %v", s, out)
		}
		return out
	}

	first := take("2026-01-01T09:00:00Z")
	approx(t, "intake kcal", first["kcal"], 130)
	approx(t, "intake protein", first["proteinG"], 24)

	t.Run("editing the supplement doesn't rewrite doses already taken", func(t *testing.T) {
		whey["doseAmount"], whey["kcal"], whey["proteinG"], whey["carbsG"], whey["fatG"] = 2, 260, 48, 8, 4
		if s, out := c.do("PUT", "/supplements/"+id, whey); s != 200 {
			t.Fatalf("update: %d %v", s, out)
		}
		second := take("2026-01-01T18:00:00Z")
		approx(t, "new intake kcal", second["kcal"], 260)

		_, list := c.do("GET", "/supplement-intakes?"+day, nil)
		intakes := list["intakes"].([]any)
		if len(intakes) != 2 {
			t.Fatalf("intakes = %d, want 2", len(intakes))
		}
		var kcal, protein float64
		for _, raw := range intakes {
			i := raw.(map[string]any)
			kcal += num(i["kcal"])
			protein += num(i["proteinG"])
		}
		approx(t, "day kcal", kcal, 130+260)
		approx(t, "day protein", protein, 24+48)
	})

	t.Run("typo-sized values are refused", func(t *testing.T) {
		bad := map[string]any{"category": "whey", "brand": "Avvatar", "doseAmount": 1, "doseUnit": "scoop", "carbsG": 2000}
		if s, _ := c.do("POST", "/supplements", bad); s != 422 {
			t.Errorf("status %d, want 422", s)
		}
	})
}
