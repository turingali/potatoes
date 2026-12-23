// Package reels connects the recipe importer to its two helpers: the media service
// (download, transcribe, pick stills) and Claude (write the recipe).
package reels

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"potatoes/backend/internal/api"
)

// MediaClient calls the media service (../media) over Railway's private network.
type MediaClient struct {
	BaseURL string // e.g. http://media.railway.internal:8080
	Token   string // shared secret, MEDIA_TOKEN on both services
	HTTP    *http.Client
}

func NewMediaClient(baseURL, token string) *MediaClient {
	return &MediaClient{
		BaseURL: strings.TrimRight(baseURL, "/"),
		Token:   token,
		// Download + transcription of a 5-minute video on CPU stays well under this.
		HTTP: &http.Client{Timeout: 6 * time.Minute},
	}
}

type extractRequest struct {
	ReelURL  string `json:"reelUrl,omitempty"`
	VideoURL string `json:"videoUrl,omitempty"`
}

type extractResponse struct {
	Caption     string  `json:"caption"`
	Author      string  `json:"author"`
	Transcript  string  `json:"transcript"`
	Language    string  `json:"language"`
	DurationSec float64 `json:"durationSec"`
	Frames      []struct {
		JPEG   []byte `json:"jpeg"` // base64 in JSON; decoded by encoding/json
		Width  int    `json:"width"`
		Height int    `json:"height"`
	} `json:"frames"`
}

type extractError struct {
	Code   string `json:"code"` // unavailable | too_long | bad_request | error
	Detail string `json:"detail"`
}

// maxExtractResponse bounds what we read: 6 stills of ~100 KB, base64'd, plus text.
const maxExtractResponse = 16 << 20

func (c *MediaClient) Extract(ctx context.Context, src api.MediaSource) (*api.ReelMedia, error) {
	body, err := json.Marshal(extractRequest{ReelURL: src.ReelURL, VideoURL: src.VideoURL})
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.BaseURL+"/extract", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.Token)
	res, err := c.HTTP.Do(req)
	if err != nil {
		return nil, fmt.Errorf("media service: %w", err)
	}
	defer res.Body.Close()
	rd := io.LimitReader(res.Body, maxExtractResponse)

	if res.StatusCode != http.StatusOK {
		var e extractError
		_ = json.NewDecoder(rd).Decode(&e)
		switch e.Code {
		case "unavailable":
			return nil, fmt.Errorf("%w: %s", api.ErrReelUnavailable, e.Detail)
		case "too_long":
			return nil, api.ErrReelTooLong
		}
		return nil, fmt.Errorf("media service: %d %s %s", res.StatusCode, e.Code, e.Detail)
	}

	var out extractResponse
	if err := json.NewDecoder(rd).Decode(&out); err != nil {
		return nil, fmt.Errorf("media service response: %w", err)
	}
	m := &api.ReelMedia{
		Caption: out.Caption, Author: out.Author, Transcript: out.Transcript,
		Language: out.Language, DurationSec: out.DurationSec,
		Frames: make([]api.Frame, 0, len(out.Frames)),
	}
	for _, f := range out.Frames {
		if len(f.JPEG) > 0 && f.Width > 0 && f.Height > 0 {
			m.Frames = append(m.Frames, api.Frame{JPEG: f.JPEG, Width: f.Width, Height: f.Height})
		}
	}
	return m, nil
}
