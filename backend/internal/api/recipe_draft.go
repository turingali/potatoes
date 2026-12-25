package api

import (
	"math"
	"strings"
)

// cleanDraft never trusts the model's output: it keeps only valid ingredients and steps and
// clamps every number to what the API accepts. Nil means there's no usable recipe.
func cleanDraft(d *RecipeDraft, frames int) *RecipeDraft {
	if d == nil || !d.IsRecipe {
		return nil
	}
	out := &RecipeDraft{IsRecipe: true, CoverFrame: d.CoverFrame}
	if frames == 0 {
		out.CoverFrame = -1
	}
	out.Title = truncateRunes(strings.TrimSpace(d.Title), 200)
	if out.Title == "" {
		out.Title = "Imported recipe"
	}
	out.Servings = d.Servings
	if !(out.Servings > 0) || math.IsInf(out.Servings, 0) {
		out.Servings = 1
	}
	out.Servings = math.Min(math.Round(out.Servings*2)/2, 100) // halves, like the app's stepper
	if out.Servings == 0 {
		out.Servings = 0.5
	}

	for _, it := range d.Ingredients {
		if len(out.Ingredients) == 50 {
			break
		}
		it.Name = truncateRunes(strings.TrimSpace(it.Name), 200)
		if it.Name == "" || !(it.Amount > 0) || math.IsInf(it.Amount, 0) {
			continue
		}
		if !itemUnits[it.Unit] {
			it.Unit = "serving"
		}
		it.Amount = math.Round(it.Amount*100) / 100
		if it.Kcal != nil {
			k := min(max(*it.Kcal, 0), 10000)
			it.Kcal = &k
		}
		it.ProteinG, it.CarbsG, it.FatG, it.FiberG = clampGrams(it.ProteinG), clampGrams(it.CarbsG), clampGrams(it.FatG), clampGrams(it.FiberG)
		out.Ingredients = append(out.Ingredients, it)
	}
	if len(out.Ingredients) == 0 {
		return nil
	}
	for _, st := range d.Steps {
		if st = truncateRunes(strings.TrimSpace(st), maxRecipeStepLen); st != "" && len(out.Steps) < maxRecipeSteps {
			out.Steps = append(out.Steps, st)
		}
	}
	if out.Steps == nil {
		out.Steps = []string{}
	}
	return out
}

func clampGrams(v *float64) *float64 {
	if v == nil || math.IsNaN(*v) {
		return nil
	}
	g := math.Round(min(max(*v, 0), 1000)*10) / 10
	return &g
}

func truncateRunes(s string, n int) string {
	if len(s) <= n { // bytes ≥ runes, so this is the common fast path
		return s
	}
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n])
}
