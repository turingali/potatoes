"""
Draws the app icon, Android adaptive icon layers, splash image and favicon from one
original pixel-art banana. Run: python3 scripts/make-icon.py  (needs Pillow)

Each character in BANANA is one pixel; '.' is transparent. Everything is scaled with
nearest-neighbour so the pixels stay crisp.
"""
import json
from pathlib import Path

from PIL import Image, ImageColor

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

BUNCH = [
    "...................tt.........",
    "...............tt..bb..tt.....",
    "...............bb..bb..bb.....",
    "...............bbb.bbb.bb.....",
    "..............ooooboooobo.....",
    ".............oyyyosyyyooyo....",
    "............oyhyyoyyyoyyyso...",
    "............oyhyooyhyoyhyyso..",
    "...........oyhyyooyhyoyhyyyso.",
    "..........oyhyyyooyhyoyhyyyso.",
    "........ooyhyyyooyyhyoyhyyyyso",
    ".....oooyhhyyysoyyhyyoyyhyyyso",
    ".ttooyyyyyyysooyyhyyyoyyhyyyso",
    ".ttoyyyyyyyysooyyhyyyoyyhyyyso",
    "....osyyyyysooyyhyyyyoyyhyyyso",
    ".....oossssooyyhyyyyooyyhyyyso",
    ".......ooooyyhhyyyysoyyhyyyso.",
    "........ooyhhyyyyysooyyhyyyso.",
    ".....oooyyyyyyyyysooyyhyyyyso.",
    "...ttoyyyyyyyyyysooyyhyyyyso..",
    "...ttoyyyyyyyyysooyyhyyyyyso..",
    "......osyyyyyysooyyhyyyyyso...",
    ".......oossssooyyhhyyyyyso....",
    ".........ooooyyhhyyyyyyso.....",
    "..........ooyyyyyyyyyyso......",
    "........ttoyyyyyyyyysso.......",
    "........ttoyyyyyyyssoo........",
    "...........oosssssoo..........",
    ".............ooooo............",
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


def sprite(rows=BANANA) -> Image.Image:
    h, w = len(rows), len(rows[0])
    assert all(len(r) == w for r in rows), "rows must be the same width"
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != ".":
                img.putpixel((x, y), (*PALETTE[ch], 255))
    return img


def decorate(img, left, top, rows, colors):
    for y, row in enumerate(rows):
        for x, pixel in enumerate(row):
            if pixel != ".":
                img.putpixel((left + x, top + y), ImageColor.getcolor(colors[pixel], "RGBA"))


def alternate(name: str) -> Image.Image:
    if name == "Bunch":
        return sprite(BUNCH)
    if name in ("Fresh", "Midnight"):
        img = sprite().resize((32, 28), Image.NEAREST)
        if name == "Fresh":
            decorate(img, 8, 2, [
                ".........gggg",
                "........glllg",
                "gggg...gllggg",
                "glllg..glggg.",
                ".ggllggggg...",
                "..ggggg......",
                "......g......",
                "......g......",
            ], {"g": "#207448", "l": "#7ACD49"})
            for x, y in [(3, 21), (21, 1), (29, 24)]:
                decorate(img, x, y, [".w.", "wyw", ".w."], {"w": "#FFFFFF", "y": "#F19324"})
        else:
            decorate(img, 9, 1, [
                "...www..",
                "..ww....",
                ".www....",
                ".www....",
                ".wwww..w",
                "..wwwwww",
                "...wwww.",
            ], {"w": "#FFF4C2"})
            for x, y in [(19, 4), (3, 21), (28, 23)]:
                decorate(img, x, y, [".s.", "sss", ".s."], {"s": "#D7C6FF"})
            for point in [(5, 3), (14, 10), (23, 1), (25, 26), (0, 17)]:
                img.putpixel(point, (255, 255, 255, 255))
        return img
    if name != "Christmas":
        raise ValueError(name)
    img = Image.new("RGBA", (18, 18))
    img.alpha_composite(sprite(), (0, 4))
    hat = [
        "....rrrr..",
        "..rrRRRRr.",
        ".rrRRRRRRr",
        ".r..rRRRRr",
        "ww..wwwwww",
        "ww..wwwwww",
    ]
    colors = {"r": "#B31E31", "R": "#FA4443", "w": "#FFFCF1"}
    decorate(img, 7, 2, hat, colors)
    for point in [(2, 4), (5, 8), (6, 2), (1, 14), (16, 15)]:
        img.putpixel(point, (255, 255, 255, 255))
    return img


def place(size: int, fill: float, bg=None, silhouette=None, source=None) -> Image.Image:
    """The sprite scaled by a whole number to fill `fill` of a `size` square, centred."""
    s = source if source is not None else sprite()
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
    plugins = json.loads((OUT.parents[1] / "app.json").read_text())["expo"]["plugins"]
    icons = next(p[1] for p in plugins if p[0] == "expo-alternate-app-icons")
    for icon in icons:
        art = alternate(icon["name"])
        bg = Image.new("RGB", (1024, 1024), icon["android"]["backgroundColor"])
        layer = place(1024, 0.72, source=art)
        bg.paste(layer, mask=layer.getchannel("A"))
        bg.save(OUT.parents[1] / icon["ios"])
        place(1024, 0.49, source=art).save(OUT.parents[1] / icon["android"]["foregroundImage"])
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
