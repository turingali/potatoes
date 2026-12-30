package foodcheck

import (
	"context"
	"os"
	"path/filepath"
	"slices"
	"testing"
)

func TestAnswers(t *testing.T) {
	got, err := answers(`{"pictures":[{"number":2,"food":false},{"number":1,"food":true}]}`, 2)
	if err != nil || !slices.Equal(got, []bool{true, false}) {
		t.Errorf("got %v, %v", got, err)
	}
	for _, bad := range []string{
		`{"pictures":[{"number":1,"food":true}]}`,
		`{"pictures":[{"number":1,"food":true},{"number":1,"food":true}]}`,
		`{"pictures":[{"number":1,"food":true},{"number":3,"food":true}]}`,
		`nope`,
	} {
		if _, err := answers(bad, 2); err == nil {
			t.Errorf("%s should be an error", bad)
		}
	}
}

// Asks Claude for real: FOOD_CHECK_DIR=dir ANTHROPIC_API_KEY=... go test -run Live -v
func TestLive(t *testing.T) {
	dir := os.Getenv("FOOD_CHECK_DIR")
	if dir == "" {
		t.Skip("FOOD_CHECK_DIR not set")
	}
	files, _ := filepath.Glob(filepath.Join(dir, "*.jpg"))
	for batch := range slices.Chunk(files, 12) {
		jpegs := make([][]byte, len(batch))
		for i, f := range batch {
			jpegs[i], _ = os.ReadFile(f)
		}
		food, err := New().CheckFood(context.Background(), jpegs)
		if err != nil {
			t.Fatal(err)
		}
		for i, f := range batch {
			t.Log(filepath.Base(f), food[i])
		}
	}
}
