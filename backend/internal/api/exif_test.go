package api

import (
	"bytes"
	"encoding/binary"
	"image"
	"image/color"
	"image/jpeg"
	"testing"
)

// withOrientation inserts a minimal little-endian EXIF block with the Orientation tag.
func withOrientation(jpg []byte, o uint16) []byte {
	tiff := []byte("II*\x00\x08\x00\x00\x00") // header, IFD0 at offset 8
	ifd := make([]byte, 2+12+4)
	binary.LittleEndian.PutUint16(ifd[0:], 1)      // one entry
	binary.LittleEndian.PutUint16(ifd[2:], 0x0112) // Orientation
	binary.LittleEndian.PutUint16(ifd[4:], 3)      // SHORT
	binary.LittleEndian.PutUint32(ifd[6:], 1)      // count
	binary.LittleEndian.PutUint16(ifd[10:], o)
	payload := append(append([]byte("Exif\x00\x00"), tiff...), ifd...)
	seg := []byte{0xFF, 0xE1, 0, 0}
	binary.BigEndian.PutUint16(seg[2:], uint16(len(payload)+2))
	seg = append(seg, payload...)
	return append(append(append([]byte{}, jpg[:2]...), seg...), jpg[2:]...)
}

func TestPhotoIsTurnedUpright(t *testing.T) {
	// 40×20, left half red, right half blue.
	img := image.NewRGBA(image.Rect(0, 0, 40, 20))
	for y := 0; y < 20; y++ {
		for x := 0; x < 40; x++ {
			c := color.RGBA{220, 0, 0, 255}
			if x >= 20 {
				c = color.RGBA{0, 0, 220, 255}
			}
			img.Set(x, y, c)
		}
	}
	var plain bytes.Buffer
	_ = jpeg.Encode(&plain, img, &jpeg.Options{Quality: 95})

	if o := exifOrientation(plain.Bytes()); o != 1 {
		t.Fatalf("no EXIF: orientation %d, want 1", o)
	}
	tagged := withOrientation(plain.Bytes(), 6)
	if o := exifOrientation(tagged); o != 6 {
		t.Fatalf("orientation %d, want 6", o)
	}
	out, w, h, err := processPhoto(tagged)
	if err != nil {
		t.Fatal(err)
	}
	if w != 20 || h != 40 {
		t.Fatalf("size %dx%d, want 20x40 (turned)", w, h)
	}
	if bytes.Contains(out, []byte("Exif")) {
		t.Error("EXIF survived")
	}
	dec, _ := jpeg.Decode(bytes.NewReader(out))
	// Turned clockwise: the left (red) half ends up on top.
	r, _, b, _ := dec.At(10, 5).RGBA()
	if r < b {
		t.Errorf("top should be red after a clockwise turn, got r=%d b=%d", r>>8, b>>8)
	}
	if o := exifOrientation([]byte("garbage")); o != 1 {
		t.Errorf("garbage: %d", o)
	}
}
