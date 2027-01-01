package foodcheck

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"testing"
)

func TestAnswers(t *testing.T) {
	got, err := answers(`{"pictures":[{"number":2,"food":false,"person":true,"same_as":1},{"number":1,"food":true,"person":false,"same_as":1}]}`, 2)
	if err != nil || !slices.Equal(got, []Answer{{Food: true}, {Person: true, SameAs: 1}}) {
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

func TestSameAs(t *testing.T) {
	got, err := answers(`{"pictures":[
		{"number":1,"food":true,"same_as":4},
		{"number":2,"food":true,"same_as":1},
		{"number":3,"food":true,"same_as":2},
		{"number":4,"food":false,"same_as":4},
		{"number":5,"food":true,"same_as":4},
		{"number":6,"food":true,"same_as":0}]}`, 6)
	if err != nil {
		t.Fatal(err)
	}
	for i, want := range []int{0, 0, 0, 3, 4, 5} {
		if got[i].SameAs != want {
			t.Errorf("picture %d is the same as %d, want %d", i, got[i].SameAs, want)
		}
	}
}

func TestCheckFood(t *testing.T) {
	wantPrompt := systemPrompt
	status, body := 200, `{"status":"completed","output":[{"type":"reasoning"},{"type":"message","content":[{"type":"output_text","text":"{\"pictures\":[{\"number\":1,\"food\":true,\"person\":true,\"same_as\":1}]}"}]}]}`
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer key" {
			t.Error("the key is missing")
		}
		var req struct {
			Instructions string
			Store        *bool
			Model        string
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Store == nil || *req.Store || req.Model != model || req.Instructions != wantPrompt {
			t.Errorf("unexpected food check request: %+v, %v", req, err)
		}
		w.WriteHeader(status)
		_, _ = w.Write([]byte(body))
	}))
	defer srv.Close()
	c := &Checker{key: "key", url: srv.URL}
	for _, wholePhoto := range []bool{false, true} {
		if wholePhoto {
			wantPrompt = wholePhotoPrompt
		}
		if got, err := c.CheckFood(context.Background(), [][]byte{{1}}, wholePhoto); err != nil || !slices.Equal(got, []Answer{{Food: true, Person: true}}) {
			t.Errorf("got %v, %v", got, err)
		}
	}
	status, body = 429, `{"error":{"code":"insufficient_quota"}}`
	if _, err := c.CheckFood(context.Background(), [][]byte{{1}}, true); err == nil {
		t.Error("running out of credit should be an error")
	}
	status, body = 200, `{"status":"incomplete"}`
	if _, err := c.CheckFood(context.Background(), [][]byte{{1}}, true); err == nil {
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
		all, err := New(os.Getenv("OPENAI_API_KEY")).CheckFood(context.Background(), jpegs, false)
		if err != nil {
			t.Fatal(err)
		}
		for i, f := range batch {
			t.Log(filepath.Base(f), all[i])
		}
	}
}
