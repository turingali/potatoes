"""
Draws the app icon, Android adaptive icon layers, splash image and favicon from one
original pixel-art banana. Run: python3 scripts/make-icon.py  (needs Pillow)

Each character in BANANA is one pixel; '.' is transparent. Everything is scaled with
nearest-neighbour so the pixels stay crisp.
"""
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "assets" / "images"

BANANA = [
    "................",
    "..............b.",
    ".............bb.",
    "tt..........oyo.",
    "oyo........oyyso",
    "oyyo......oyhyso",
    ".oyyoo..ooyhyyso",
    ".oyhyyooyyhyyso.",
    "..oyhhyyyhhyyso.",
    "..oyyyhhhhyysso.",
    "...osyyyyyyssso.",
    "....oossssssoo..",
    "......oooooo....",
    "................",
]

PALETTE = {
    "o": (74, 50, 18),     # outline
    "y": (246, 201, 58),   # peel
    "h": (255, 236, 150),  # highlight
    "s": (214, 158, 42),   # shade
    "b": (122, 83, 32),    # stem
    "t": (58, 42, 16),     # tip
}

BACKGROUND = (246, 245, 242)  # the app's background colour (colors.background)


def sprite() -> Image.Image:
    h, w = len(BANANA), len(BANANA[0])
    assert all(len(r) == w for r in BANANA), "rows must be the same width"
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    for y, row in enumerate(BANANA):
        for x, ch in enumerate(row):
            if ch != ".":
                img.putpixel((x, y), (*PALETTE[ch], 255))
    return img


def place(size: int, fill: float, bg=None, silhouette=None) -> Image.Image:
    """The sprite scaled by a whole number to fill `fill` of a `size` square, centred."""
    s = sprite()
    scale = max(1, int(size * fill) // max(s.size))
    big = s.resize((s.width * scale, s.height * scale), Image.NEAREST)
    if silhouette:
        alpha = big.getchannel("A")
        big = Image.new("RGBA", big.size, (*silhouette, 255))
        big.putalpha(alpha)
    canvas = Image.new("RGBA", (size, size), (*bg, 255) if bg else (0, 0, 0, 0))
    canvas.alpha_composite(big, ((size - big.width) // 2, (size - big.height) // 2))
    return canvas


def main() -> None:
    # Store/home-screen icon: full square, banana on the app background.
    place(1024, 0.72, bg=BACKGROUND).save(OUT / "icon.png")
    # Android adaptive icon: the launcher masks it to a circle/squircle and only the centre
    # ~66% is always visible, so the foreground banana stays well inside that.
    place(1024, 0.6).save(OUT / "android-icon-foreground.png")
    Image.new("RGBA", (1024, 1024), (*BACKGROUND, 255)).save(OUT / "android-icon-background.png")
    place(1024, 0.6, silhouette=(255, 255, 255)).save(OUT / "android-icon-monochrome.png")
    # Splash: transparent banana; the splash background colour is set in app.json.
    place(512, 1.0).save(OUT / "splash-icon.png")
    place(48, 1.0, bg=BACKGROUND).save(OUT / "favicon.png")
    # Big side-by-side preview for checking the art.
    place(512, 0.8, bg=BACKGROUND).save("/tmp/banana-preview.png")
    print("wrote icons to", OUT)


if __name__ == "__main__":
    main()
