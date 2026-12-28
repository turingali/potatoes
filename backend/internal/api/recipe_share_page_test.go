package api

import "testing"

func TestFormatAmount(t *testing.T) {
	for _, c := range []struct {
		amount float64
		unit   string
		want   string
	}{
		{1.5, "cup", "1½ cups"}, {1, "cup", "1 cup"}, {0.33, "cup", "⅓ cup"}, {1.875, "cup", "1⅞ cups"},
		{2.99, "tbsp", "3 tbsp"}, {0.02, "tsp", "⅛ tsp"}, {2, "piece", "2"}, {0.5, "piece", "½"},
		{1.02, "cup", "1 cup"}, {250.4, "g", "250 g"}, {2.55, "g", "2.6 g"}, {2, "serving", "2 servings"},
	} {
		if got := formatAmount(c.amount, c.unit); got != c.want {
			t.Errorf("%v %s = %q, want %q", c.amount, c.unit, got, c.want)
		}
	}
}

func TestFoodPictures(t *testing.T) {
	for name, want := range map[string]string{
		"Kidney beans (rajma)": "beans", "Ginger garlic paste": "garlic", "Coconut milk": "coconut", "Eggplant": "eggplant", "Xanthan gum": "bowl",
	} {
		if got := foods.picture(name); got == "" || got != foods.sprites[want] {
			t.Errorf("%s doesn't get the %s picture", name, want)
		}
	}
}

func TestSharePath(t *testing.T) {
	for title, want := range map[string]string{
		"Mum's Rajma Chawal": "/r/mums-rajma-chawal-code", "आलू जीरा": "/r/code", "  -- ": "/r/code",
	} {
		if got := sharePath(title, "code"); got != want {
			t.Errorf("%q: %s, want %s", title, got, want)
		}
	}
}
