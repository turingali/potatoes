package api_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	"io"
	"mime/multipart"
	"net/http"
	"sync"
	"testing"
	"time"

	"potatoes/backend/internal/api"
)

type memStore struct {
	mu    sync.Mutex
	files map[string][]byte
}

func (m *memStore) Put(_ context.Context, key string, data []byte, _ string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.files[key] = data
	return nil
}

func (m *memStore) PutReader(_ context.Context, key string, r io.Reader, size int64, _ string) error {
	data, err := io.ReadAll(io.LimitReader(r, size))
	if err != nil {
		return err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	m.files[key] = data
	return nil
}

func (m *memStore) Delete(_ context.Context, key string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	delete(m.files, key)
	return nil
}

func (m *memStore) SignedURL(_ context.Context, key string, _ time.Duration) (string, error) {
	return "https://files.example/" + key + "?sig=x", nil
}

func (m *memStore) only(t *testing.T) []byte {
	t.Helper()
	m.mu.Lock()
	defer m.mu.Unlock()
	if len(m.files) != 1 {
		t.Fatalf("store has %d files, want 1", len(m.files))
	}
	for _, v := range m.files {
		return v
	}
	return nil
}

// jpegWithGPS makes a w×h JPEG carrying an EXIF block with a fake GPS marker.
func jpegWithGPS(w, h int) []byte {
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	for x := 0; x < w; x++ {
		img.Set(x, x%h, color.RGBA{200, 80, 20, 255})
	}
	var plain bytes.Buffer
	_ = jpeg.Encode(&plain, img, nil)
	b := plain.Bytes()
	payload := append([]byte("Exif\x00\x00"), []byte("GPSLatitude=31.5204;GPSLongitude=74.3587")...)
	app1 := []byte{0xFF, 0xE1, byte((len(payload) + 2) >> 8), byte(len(payload) + 2)}
	app1 = append(app1, payload...)
	return append(append(append([]byte{}, b[:2]...), app1...), b[2:]...) // right after SOI
}

func (c *client) upload(mealID string, data []byte) (int, map[string]any) {
	c.t.Helper()
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	h := make(map[string][]string)
	h["Content-Disposition"] = []string{`form-data; name="photo"; filename="meal.jpg"`}
	h["Content-Type"] = []string{"image/jpeg"}
	part, _ := mw.CreatePart(h)
	_, _ = part.Write(data)
	_ = mw.Close()
	req, _ := http.NewRequest("PUT", c.srv.URL+"/meals/"+mealID+"/photo", &body)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	req.Header.Set("Authorization", "Bearer "+c.token)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		c.t.Fatal(err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	var out map[string]any
	_ = json.Unmarshal(raw, &out)
	return res.StatusCode, out
}

func TestMealPhotos(t *testing.T) {
	store := &memStore{files: map[string][]byte{}}
	srv := setupWith(t, api.Options{VerifyGoogle: fakeGoogle, Photos: store})
	alice := &client{t: t, srv: srv}
	alice.signIn("google:alice:alice@example.com")
	bob := &client{t: t, srv: srv}
	bob.signIn("google:bob:bob@example.com")
	_, m := alice.do("POST", "/meals", meal("Biryani"))
	mealID := m["id"].(string)
	if m["photo"] != nil {
		t.Fatalf("new meal has a photo: %v", m["photo"])
	}

	t.Run("upload strips metadata and shrinks", func(t *testing.T) {
		s, out := alice.upload(mealID, jpegWithGPS(3200, 1800))
		if s != 200 {
			t.Fatalf("upload: %d %v", s, out)
		}
		p := out["photo"].(map[string]any)
		if p["width"] != float64(1600) || p["height"] != float64(900) {
			t.Errorf("size = %vx%v, want 1600x900", p["width"], p["height"])
		}
		stored := store.only(t)
		if bytes.Contains(stored, []byte("Exif")) || bytes.Contains(stored, []byte("GPS")) {
			t.Error("stored photo still has EXIF/GPS data")
		}
		if _, err := jpeg.Decode(bytes.NewReader(stored)); err != nil {
			t.Errorf("stored file isn't a JPEG: %v", err)
		}
		if _, got := alice.do("GET", "/meals/"+mealID, nil); got["photo"] == nil {
			t.Error("GET meal lost the photo")
		}
		if _, got := alice.do("PUT", "/meals/"+mealID, meal("Biryani (big)")); got["photo"] == nil {
			t.Error("editing the meal dropped the photo")
		}
	})

	t.Run("replacing keeps one file", func(t *testing.T) {
		if s, _ := alice.upload(mealID, jpegWithGPS(400, 300)); s != 200 {
			t.Fatalf("replace: %d", s)
		}
		store.only(t)
	})

	t.Run("only the owner can change it", func(t *testing.T) {
		if s, _ := bob.upload(mealID, jpegWithGPS(10, 10)); s != 404 {
			t.Errorf("bob upload: %d, want 404", s)
		}
		if s, _ := bob.do("DELETE", "/meals/"+mealID+"/photo", nil); s != 404 {
			t.Errorf("bob delete: %d, want 404", s)
		}
	})

	t.Run("rejects non-images", func(t *testing.T) {
		if s, _ := alice.upload(mealID, []byte("definitely not a jpeg, just text pretending")); s != 422 {
			t.Errorf("text upload: %d, want 422", s)
		}
	})

	t.Run("remove photo, and deleting a meal removes its file", func(t *testing.T) {
		if _, out := alice.do("DELETE", "/meals/"+mealID+"/photo", nil); out["photo"] != nil {
			t.Errorf("photo still set: %v", out)
		}
		if n := len(store.files); n != 0 {
			t.Errorf("%d files left after removing photo", n)
		}
		alice.upload(mealID, jpegWithGPS(50, 50))
		alice.do("DELETE", "/meals/"+mealID, nil)
		if n := len(store.files); n != 0 {
			t.Errorf("%d files left after deleting meal", n)
		}
	})
}

func TestPhotosDisabledWithoutStorage(t *testing.T) {
	srv := setup(t, false)
	c := &client{t: t, srv: srv}
	c.signIn("google:x:x@example.com")
	_, m := c.do("POST", "/meals", meal("Toast"))
	if s, _ := c.upload(fmt.Sprint(m["id"]), jpegWithGPS(10, 10)); s != 503 {
		t.Errorf("upload without storage: %d, want 503", s)
	}
}
