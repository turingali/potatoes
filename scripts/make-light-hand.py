"""Makes the widget's light handwriting: Covered By Your Grace with thinner strokes.

The font has one weight, so this shaves the edge off every stroke. It keeps only what the
widget writes: digits, spaces and English month names.

    pip install fonttools shapely
    python scripts/make-light-hand.py
"""

import calendar
from pathlib import Path

from fontTools.pens.basePen import BasePen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from shapely.geometry import Polygon
from shapely.ops import unary_union

FONTS = Path(__file__).parent.parent / "assets" / "fonts"
NAME = "CoveredByYourGrace-Light"
TEXT = "0123456789 " + "".join(calendar.month_name)
# How much comes off each side of a stroke, as a share of the font's size.
SHAVE = 0.012


class Outline(BasePen):
    """Collects a glyph's outline as points, with curves cut into short lines."""

    def __init__(self, glyphs):
        super().__init__(glyphs)
        self.rings = []

    def _moveTo(self, p):
        self.rings.append([p])

    def _lineTo(self, p):
        self.rings[-1].append(p)

    def _curveToOne(self, b, c, d):
        a = self.rings[-1][-1]
        for i in range(1, 9):
            t = i / 8
            u = 1 - t
            self.rings[-1].append(
                tuple(u**3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t**3 * d[k] for k in (0, 1))
            )


def area(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) / 2


def shaved(rings, by, detail):
    """The shape with `by` taken off every edge. Holes run the other way round from solid parts."""
    solid_way = area(max(rings, key=lambda r: abs(area(r)))) > 0
    solid = unary_union([Polygon(r).buffer(0) for r in rings if (area(r) > 0) == solid_way])
    holes = unary_union([Polygon(r).buffer(0) for r in rings if (area(r) > 0) != solid_way])
    thin = solid.difference(holes).buffer(-by).simplify(detail)
    return [part for part in getattr(thin, "geoms", [thin]) if not part.is_empty]


font = TTFont(FONTS / "CoveredByYourGrace.ttf")
options = Options()
options.hinting = False
subsetter = Subsetter(options)
subsetter.populate(text=TEXT)
subsetter.subset(font)

size = font["head"].unitsPerEm
glyphs = font.getGlyphSet()
light = {}
for glyph in set(font.getBestCmap().values()):
    outline = Outline(glyphs)
    glyphs[glyph].draw(outline)
    rings = [r for r in outline.rings if len(r) > 3]
    if not rings:
        continue
    pen = TTGlyphPen(None)
    for part in shaved(rings, SHAVE * size, size * 0.0008):
        for ring in (part.exterior, *part.interiors):
            points = [(round(x), round(y)) for x, y in ring.coords[:-1]]
            pen.moveTo(points[0])
            for point in points[1:]:
                pen.lineTo(point)
            pen.closePath()
    light[glyph] = pen.glyph()
for glyph, shape in light.items():
    font["glyf"][glyph] = shape
    shape.recalcBounds(font["glyf"])
    font["hmtx"][glyph] = (font["hmtx"][glyph][0], shape.xMin)

for record in font["name"].names:
    if record.nameID in (1, 3, 4, 6, 16):
        record.string = NAME
font.save(FONTS / f"{NAME}.ttf")
