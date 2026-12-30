package foodcheck

import (
	"context"
	"net/http"
	"net/http/httptest"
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

func TestCheckFood(t *testing.T) {
	status, body := 200, `{"status":"completed","output":[{"type":"reasoning"},{"type":"message","content":[{"type":"output_text","text":"{\"pictures\":[{\"number\":1,\"food\":true}]}"}]}]}`
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer key" {
			t.Error("the key is missing")
		}
		w.WriteHeader(status)
		_, _ = w.Write([]byte(body))
	}))
	defer srv.Close()
	c := &Checker{key: "key", url: srv.URL}
	if got, err := c.CheckFood(context.Background(), [][]byte{{1}}); err != nil || !slices.Equal(got, []bool{true}) {
		t.Errorf("got %v, %v", got, err)
	}
	status, body = 429, `{"error":{"code":"insufficient_quota"}}`
	if _, err := c.CheckFood(context.Background(), [][]byte{{1}}); err == nil {
		t.Error("running out of credit should be an error")
	}
	status, body = 200, `{"status":"incomplete"}`
	if _, err := c.CheckFood(context.Background(), [][]byte{{1}}); err == nil {
		t.Error("half an answer should be an error")
	}
}

// Asks OpenAI for real: FOOD_CHECK_DIR=dir OPENAI_API_KEY=... go test -run Live -v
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
		food, err := New(os.Getenv("OPENAI_API_KEY")).CheckFood(context.Background(), jpegs)
		if err != nil {
			t.Fatal(err)
		}
		for i, f := range batch {
			t.Log(filepath.Base(f), food[i])
		}
	}
}
