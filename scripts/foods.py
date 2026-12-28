"""Every food, described as solids and paint on a 24x24 grid (keep to 1.5..22.5 for the outline)."""
import math

import numpy as np

from food_engine import Food

FOODS = {}


def food(fn):
    FOODS[fn.__name__.rstrip("_")] = fn
    return fn


LEAF, LEAF_D, LEAF_L = "#5fa03a", "#3f7a34", "#8cc152"
STEM = "#7a5a34"
CREAM = "#f3e6c8"


def leaf(f, x0, y0, x1, y1, w, color=LEAF, vein=LEAF_L):
    f.tube([(x0, y0), (x1, y1)], [w * 0.35, w, w * 0.8, 0.5], color)
    return f.stroke([(x0, y0), (x1, y1)], 0.45, vein)


def bowl(f, inside, color="#5b86b5", band="#e8eef2"):
    f.ball(12, 11.5, 10, 10, color, gloss=0.6, clip=lambda x, y: y > 11.5)
    f.face([(8, 20), (16, 20), (16, 22), (8, 22)], color, (0, 0.3, 1), sep=0)
    f.stroke([(1, 14), (12, 16.5), (23, 14)], 0.6, band)
    f.ball(12, 11.5, 10, 3.6, inside, sep=0)
    return f


# ---- Vegetables ----
@food
def tomato(f):
    f.ball(12, 13.2, 9.6, 8.6, "#dc3d2c", gloss=1.2)
    for a in (-160, -105, -50, 10, 60):
        r = math.radians(a)
        f.tube([(12, 6.3), (12 + 5.4 * math.cos(r), 6.6 + 3.4 * math.sin(r) + 1)], [1.2, 0.5], LEAF_D, sep=0.2)
    f.tube([(12, 6.5), (12.8, 2.6)], [1, 0.8], LEAF)


@food
def onion(f):
    f.tube([(12, 8), (12, 2.4)], [2.6, 0.9], "#c98a4a")
    f.ball(12, 13.6, 9.4, 7.6, "#b0486e", gloss=1.1, sep=0)
    for dx in (-5.6, 0, 5.6):
        f.stroke([(12, 5), (12 + dx * 1.7, 13), (12, 21.4)], 0.42, "#d987a2")
    f.tube([(11, 21), (10.4, 22.2)], [0.6], CREAM)
    f.tube([(13, 21), (13.6, 22.2)], [0.6], CREAM)


@food
def garlic(f):
    f.tube([(12, 9), (12.6, 2.4)], [2.6, 1], "#e9dcc0")
    f.ball(6.8, 14.8, 5, 6.2, "#efe3d0", rot=14)
    f.ball(17.2, 14.8, 5, 6.2, "#efe3d0", rot=-14)
    f.ball(12, 14.6, 5.2, 7.2, "#f6ecdc", gloss=0.7, sep=0.42)
    f.stroke([(12, 9), (10.6, 14), (11.6, 20)], 0.4, "#c9a3b5")
    f.stroke([(6, 11), (4.4, 15), (6.4, 19)], 0.4, "#d3b2bf")
    f.stroke([(18, 11), (19.6, 15), (17.6, 19)], 0.4, "#d3b2bf")


@food
def ginger(f):
    c = "#d2a261"
    f.tube([(4, 16), (12, 13), (20, 15)], [2.8, 4, 3], c)
    f.tube([(9, 12), (8, 5)], [3, 2.4], c, sep=0.2)
    f.tube([(15, 13), (18, 6)], [2.8, 2.2], c, sep=0.2)
    f.tube([(12, 16), (12, 20.4)], [2.8, 2], c, sep=0.2)
    f.spot(8, 3.8, 1.6, 1.2, "#f0d58c")
    for x, y in ((5, 15), (10, 14), (16, 15), (12, 18), (8.4, 8)):
        f.stroke([(x - 1.6, y), (x + 1.4, y + 1)], 0.45, "#a87840")


@food
def carrot(f):
    for x1, y1 in ((12.6, 2), (18, 2.4), (21.6, 6.6)):
        f.tube([(16, 8), (x1, y1)], [0.9, 1.5, 0.7], LEAF)
    f.tube([(16.2, 8.2), (3, 21.2)], [4.3, 3.4, 0.8], "#ee7f2d", gloss=0.6)
    for x, y in ((14.4, 13.2), (8.6, 12.4), (8.6, 17.6)):
        f.stroke([(x - 1, y - 1), (x + 0.8, y + 0.8)], 0.45, "#c25a1c")


@food
def potato(f):
    f.ball(12, 12.6, 10, 7.6, "#cf9d5c", rot=-18, gloss=0.4)
    for x, y in ((7, 12), (12.5, 16), (16.5, 9.6), (11, 9)):
        f.spot(x, y, 1, 0.6, "#93643a")


@food
def sweetpotato(f):
    f.tube([(3, 18), (10, 15), (14, 9), (21, 5)], [0.8, 5.2, 5.4, 0.8], "#b4553f", gloss=0.4)
    f.ball(6.8, 16.6, 3.2, 4.2, "#f2a04a", rot=30, sep=0.2)
    f.stroke([(12, 10), (14, 12)], 0.4, "#7f3630")
    f.stroke([(15, 8), (17, 9.4)], 0.4, "#7f3630")


@food
def bellpepper(f):
    c = "#4c9a3b"
    f.ball(6.8, 14, 5, 7.8, c, gloss=0.8)
    f.ball(17.2, 14, 5, 7.8, c)
    f.ball(12, 14.4, 5, 8, c, gloss=0.9, sep=0.35)
    f.tube([(12, 7.6), (12.4, 4.6), (15, 2.4)], [1.7, 1.1, 1.1], "#8fb04a")


@food
def chilli(f):
    f.tube([(17, 7), (17, 18), (10, 20), (2.6, 19.4)], [3.3, 3.5, 2.6, 0.6], "#d4302a", gloss=1.2)
    f.ball(17, 6.4, 3.6, 2, LEAF_D, sep=0.2)
    f.tube([(17, 6), (17.4, 3.6), (20, 2)], [1.1, 0.8], LEAF)


@food
def greenchilli(f):
    f.tube([(17, 7), (17, 18), (10, 20), (2.6, 19.4)], [2.8, 3, 2.2, 0.6], "#5aa83a", gloss=1.2)
    f.ball(17, 6.4, 3.2, 1.8, "#38702f", sep=0.2)
    f.tube([(17, 6), (17.4, 3.6), (20, 2)], [1, 0.8], "#7d9a48")


@food
def corn(f):
    f.tube([(16.5, 5), (8, 17)], [3.4, 4.8, 4.4], "#f2c23a")
    gx = np.floor((f.x * 0.82 + f.y * 0.58) / 2.0) + np.floor((-f.x * 0.58 + f.y * 0.82) / 2.0)
    f.paint((gx % 2 == 0), "#d99a24")
    f.tube([(5, 21), (3, 14), (8, 8)], [2.6, 3, 0.6], LEAF)
    f.tube([(6, 21.4), (16, 21), (18, 12)], [2.6, 3, 0.6], LEAF_D)


@food
def broccoli(f):
    f.tube([(12, 21), (12, 13)], [2.6, 3.2], "#9cc067")
    for x, y, r in ((6, 11, 4.4), (18, 11, 4.4), (12, 13, 3.8), (8.8, 6.6, 4.4), (15.2, 6.6, 4.4), (12, 9.4, 4)):
        f.ball(x, y, r, r * 0.92, "#3f8a3c", sep=0.28)
    for x, y in ((5, 9), (9, 5), (14, 5), (12, 9), (17, 10), (11, 13)):
        f.spot(x, y, 0.7, 0.6, "#7ab84e")


@food
def cauliflower(f):
    f.tube([(4, 12), (4, 20), (12, 21)], [1.6, 3, 2], LEAF)
    f.tube([(20, 12), (20, 20), (12, 21)], [1.6, 3, 2], LEAF_D)
    for x, y, r in ((7, 11, 4.2), (17, 11, 4.2), (12, 15, 4.6), (9, 7, 4), (15, 7, 4), (12, 10.4, 4)):
        f.ball(x, y, r, r * 0.92, "#f2e7c9", sep=0.24)


@food
def cucumber(f):
    f.tube([(5, 19), (19, 6)], [4, 4.4, 3.6], "#4a8f3c", gloss=0.6)
    for d in (-1.8, 0.6):
        f.stroke([(8 + d, 19 + d), (19 + d, 8.6 + d)], 0.35, "#7ab655")
    f.ball(6, 17.6, 4.4, 4.4, "#3d7a34", sep=0.2)
    f.ball(5.8, 17.6, 3.6, 3.6, "#d8eaa6", sep=0)
    for a in range(0, 360, 72):
        f.spot(5.8 + 1.7 * math.cos(math.radians(a)), 17.6 + 1.7 * math.sin(math.radians(a)), 0.55, 0.55, "#8fbf5a")


@food
def eggplant(f):
    f.tube([(16, 8), (14, 14), (8, 16)], [3.4, 5, 6], "#5b3472", gloss=1.3)
    f.ball(16.6, 6.8, 4, 2.8, "#5a8f3a", rot=35, sep=0.3)
    f.tube([(17.6, 5.6), (20.6, 2.4)], [1.3, 1], "#79a84a")


@food
def mushroom(f):
    f.tube([(12, 12), (12, 20)], [3.4, 3.8], "#efe0c4")
    f.ball(12, 12.4, 10, 9.4, "#b57a4a", gloss=0.5, sep=0.45, clip=lambda x, y: y < 13.4)
    for x, y, r in ((7, 8.4, 1.5), (13.4, 6, 1.7), (17.6, 10.4, 1.3)):
        f.spot(x, y, r, r * 0.8, "#e6c79c")


@food
def avocado(f):
    f.tube([(14.6, 6.4), (10.6, 14.4)], [4.2, 7.4], "#3f6b33")
    f.tube([(14.4, 6.8), (10.6, 14.2)], [3.1, 6.2], "#c9d977", sep=0)
    f.tube([(14, 7.8), (10.6, 14.2)], [1.9, 5], "#e6e79a", sep=0)
    f.ball(10.4, 14.8, 3.4, 3.4, "#8a5a34", gloss=1.4, sep=0.35)


@food
def leafy(f):
    for x1, y1, w, c in ((4, 7, 3.6, LEAF_D), (20, 7, 3.6, LEAF_D), (8.4, 4.6, 3.8, LEAF), (15.6, 4.6, 3.8, LEAF), (12, 6, 4.2, LEAF_L)):
        leaf(f, 12, 18, x1, y1, w, c, "#b6dc7c")
    for x in (10, 12, 14):
        f.tube([(12, 16), (x, 21.6)], [1.1, 0.9], "#c5dc9a", sep=0.15)


@food
def herbs(f):
    f.tube([(11, 22), (13, 14), (12, 4)], [0.8, 0.6], "#6f9a46")
    for x0, y0, x1, y1, c in ((12.4, 17, 4, 14.6, LEAF_D), (12.6, 16, 20.6, 12.6, LEAF_D), (12.6, 12, 4.4, 8, LEAF), (12.6, 11, 20, 6.4, LEAF)):
        leaf(f, x0, y0, x1, y1, 2.5, c)
    leaf(f, 12.4, 9, 11.8, 2, 2.4, "#74b545")


@food
def springonion(f):
    for x0, x1, x2 in ((8.4, 9, 3.4), (12, 12, 12.6), (15.6, 15, 20.6)):
        f.tube([(x0, 19), (x1, 11), (x2, 2.6)], [1.9, 1.5, 1.2, 0.8], LEAF, sep=0.35)
        f.stroke([(x0, 21), (x0, 13.6)], 2.4, "#f3efdc")
        f.ball(x0, 19.6, 2.2, 1.9, "#f6f1e2", sep=0.2)
    f.face([(5.6, 13.4), (18.4, 13.4), (18.4, 15.4), (5.6, 15.4)], "#c9543a", (0, 0, 1))


@food
def cabbage(f):
    f.ball(12, 12.4, 10, 9.4, "#86b655")
    f.tube([(3, 9), (4, 21), (13, 20)], [1.4, 3.4, 1.4], "#6fa345", sep=0.35)
    f.tube([(21, 9), (20, 21), (11, 20)], [1.4, 3.4, 1.4], "#5e9240", sep=0.35)
    f.stroke([(12, 20), (12, 5)], 0.6, "#dcecb0")
    for d in (-1, 1):
        f.stroke([(12, 15), (12 + 5.6 * d, 9)], 0.45, "#c3dc92")
        f.stroke([(12, 10), (12 + 3.6 * d, 5.4)], 0.45, "#c3dc92")


@food
def peas(f):
    f.tube([(2.6, 9), (6, 21), (18, 21), (21.4, 9)], [0.8, 4, 4, 0.8], "#4f9a3a")
    for x, y in ((6.6, 14.4), (10.4, 16.4), (14.2, 16.2), (17.8, 14)):
        f.ball(x, y, 2.4, 2.4, "#9bd05a", gloss=1.4, sep=0.35)
    f.tube([(21, 9), (21.6, 5)], [0.9, 0.7], LEAF)


@food
def beans(f):
    for x, y, rot, c in ((7.4, 8, -30, "#a63d33"), (16.4, 8.6, 35, "#8c2f2b"), (11.6, 16.4, 0, "#b5473a")):
        f.ball(x, y, 5.4, 3.9, c, rot=rot, gloss=1.4)
    f.spot(11.6, 19.2, 1.8, 0.7, "#ecd2b0")
    f.spot(5.8, 10.8, 1.3, 0.7, "#ecd2b0", rot=-30)
    f.spot(18.4, 11, 1.2, 0.7, "#ecd2b0", rot=35)


@food
def chickpeas(f):
    for x, y in ((7, 8.4), (16.4, 8), (5.8, 16.4), (17.8, 16.2), (12, 13)):
        f.ball(x, y, 4.3, 4.1, "#dfb56c", gloss=0.6)
        f.spot(x + 1.2, y + 0.6, 0.7, 0.9, "#b98846")


@food
def lentils(f):
    bowl(f, "#e2972f", "#8a5a2e", "#c99a5e")
    f.ball(12, 11.4, 8.6, 5.4, "#e2972f", sep=0, clip=lambda x, y: y < 13)
    for x, y in ((5.6, 11), (8.4, 9), (8.6, 12), (11.6, 10.6), (11.4, 7.6), (14.4, 9), (15, 12), (17.8, 10.6)):
        f.ball(x, y, 1.5, 1.1, "#efab42", sep=0.3)


# ---- Fruit ----
def citrus(f, skin, flesh):
    f.ball(12, 12, 10.2, 7.8, skin, rot=-20, gloss=0.8)
    f.tube([(20.2, 8.8), (21.6, 8.2)], [1.4, 0.9], skin, sep=0)
    f.ball(9, 14.2, 6.9, 6.9, skin, sep=0.4)
    f.ball(9, 14.2, 5.9, 5.9, "#fbf6dc", sep=0)
    f.ball(9, 14.2, 5, 5, flesh, sep=0)
    for a in range(0, 180, 45):
        r = math.radians(a + 10)
        f.stroke([(9 - 5 * math.cos(r), 14.2 - 5 * math.sin(r)), (9 + 5 * math.cos(r), 14.2 + 5 * math.sin(r))], 0.4, "#fbf6dc")


@food
def lemon(f):
    citrus(f, "#f0c62e", "#f7de6a")


@food
def lime(f):
    citrus(f, "#5fa336", "#b6dc6a")


@food
def orange(f):
    f.ball(12, 13, 9.4, 9, "#ef8b2a", gloss=0.8)
    for x, y in ((8, 16), (13, 18), (16, 13), (12, 11), (17, 17)):
        f.spot(x, y, 0.5, 0.5, "#cc6a1c")
    leaf(f, 12, 4.6, 18.6, 3.4, 1.9)
    f.tube([(12, 5.4), (11.6, 3)], [0.8], STEM)


@food
def banana(f):
    f.tube([(19.4, 3.4), (20, 14), (14, 21), (3.4, 17.6)], [1.2, 3.8, 4, 1.2], "#f3c93a", gloss=0.6)
    f.stroke([(19, 6), (17.6, 14), (12, 18), (5, 17)], 0.42, "#cf9a26")
    f.spot(19.4, 2.8, 1.8, 1.4, "#6b4a24")
    f.spot(3, 17.6, 1.2, 1.4, "#6b4a24")


@food
def apple(f):
    f.ball(8.4, 13.6, 6.6, 8, "#d63a34", gloss=1.2)
    f.ball(15.6, 13.6, 6.6, 8, "#d63a34", sep=0)
    f.ball(12, 14.6, 6, 7, "#d63a34", sep=0)
    f.spot(12, 6.6, 2.4, 0.9, "#8d2430")
    f.tube([(12, 7), (12.6, 2.6)], [0.8], STEM)
    leaf(f, 13, 5, 18.6, 3, 1.9)


@food
def mango(f):
    f.ball(11.6, 13, 10, 7.8, "#f0a52e", rot=-32, gloss=0.8)
    f.spot(16.6, 8.4, 5.4, 5, "#dd5a36", rot=-32)
    f.tube([(18.2, 5.6), (18.8, 3.6)], [0.8], STEM)
    leaf(f, 17.6, 4.6, 11, 3.2, 1.8)


@food
def pineapple(f):
    f.ball(12, 15, 7, 7.4, "#e8ac32")
    a, b = np.floor((f.x + f.y) / 2.6), np.floor((f.x - f.y) / 2.6)
    f.paint((a + b) % 2 == 0, "#bd7a22")
    for x1, y1, c in ((5.6, 4.6, LEAF_D), (18.4, 4.6, LEAF_D), (8.6, 2.6, LEAF), (15.4, 2.6, LEAF), (12, 1.8, "#74b545")):
        f.tube([(12, 9), (x1, y1)], [2, 1.7, 0.6], c, sep=0.25)


@food
def strawberry(f):
    f.tube([(12, 9.6), (12, 18.6)], [8, 6.6, 2.8], "#dd3440", gloss=0.9)
    for x, y in ((7, 10.6), (12, 12.4), (17, 10.6), (9.4, 15), (14.6, 15), (12, 18.4)):
        f.spot(x, y, 0.55, 0.75, "#ffd98a")
    for x1, y1 in ((4.6, 6.6), (19.4, 6.6), (8.6, 8), (15.4, 8)):
        f.tube([(12, 4.4), (x1, y1)], [1.7, 0.7], LEAF, sep=0.25)
    f.tube([(12, 4.6), (12.4, 2)], [0.9], LEAF_D)


@food
def berries(f):
    for x, y, r in ((7.4, 10, 5), (16.6, 9.4, 5), (12, 16.4, 5.4)):
        f.ball(x, y, r, r, "#4a5fa8", gloss=1)
        f.spot(x + 0.4, y + 0.4, 1.7, 1.4, "#2b3568")
    leaf(f, 12, 5, 17, 2.6, 1.6)


@food
def coconut(f):
    f.ball(12, 12, 9.8, 9.4, "#7a4d2c")
    for x, y in ((4, 13), (6, 17), (18, 18), (20, 12), (16, 21)):
        f.stroke([(x, y), (x + 1.4, y + 1.6)], 0.4, "#a87646")
    f.ball(12, 9.4, 8.4, 5.6, "#f8f2e4", sep=0)
    f.ball(12, 9.8, 6.2, 3.8, "#cfe0de", sep=0)
    f.stroke([(8, 9), (12, 8), (15, 8.6)], 0.5, "#ffffff")


@food
def nuts(f):
    f.tube([(5, 18.4), (13.6, 12), (18.4, 5)], [4.6, 3, 4.2], "#d6a560", gloss=0.3)
    for x, y in ((4, 17), (7.4, 19.4), (8, 14.8), (12, 13.6), (14.6, 9.4), (17.4, 3.6), (19.6, 6.6)):
        f.stroke([(x - 0.8, y + 0.8), (x + 0.8, y - 0.8)], 0.45, "#a87436")
    f.ball(17.4, 17.6, 4.4, 3.4, "#b5713c", rot=-30, gloss=0.8)
    f.stroke([(14.6, 18.8), (19.8, 15.8)], 0.4, "#8a4f28")


# ---- Protein ----
@food
def egg(f):
    f.tube([(12, 8.6), (12, 14)], [5.4, 8], "#f4dfc2", gloss=0.9)


@food
def chicken(f):
    f.tube([(10, 14), (4, 20)], [2, 1.4], CREAM)
    f.ball(3.2, 18.8, 1.8, 1.7, CREAM, sep=0)
    f.ball(5, 20.8, 1.8, 1.7, CREAM, sep=0)
    f.tube([(15.6, 8.4), (8.4, 15.4)], [6.4, 5.2, 2], "#c8743a", gloss=0.9, sep=0.4)
    for x, y in ((18, 12), (14, 13.6), (12, 10)):
        f.stroke([(x - 1, y), (x + 1, y + 0.6)], 0.45, "#96502a")


@food
def meat(f):
    f.ball(12, 13.8, 10.2, 7.8, "#8e2f33", rot=-12)
    f.ball(12, 12, 10.2, 7.8, "#f0d6c0", rot=-12, sep=0)
    f.ball(12, 12, 8.8, 6.4, "#cf4a48", rot=-12, sep=0)
    f.stroke([(6, 14), (10, 12), (12, 16)], 0.5, "#f0c4b4")
    f.stroke([(14, 7.6), (15, 11), (19, 12)], 0.5, "#f0c4b4")
    f.ball(8.4, 10, 2, 1.7, "#f7eedd", sep=0.2)


@food
def bacon(f):
    for dy in (0, 8):
        f.tube([(2.6, 10 + dy), (9, 1 + dy), (14, 16 + dy), (21.4, 5 + dy)], [3], "#c4473c")
        f.stroke([(2.6, 10 + dy), (9, 1 + dy), (14, 16 + dy), (21.4, 5 + dy)], 0.8, "#f2cfae")
        f.stroke([(2.6, 8 + dy), (9, -1 + dy), (14, 14 + dy), (21.4, 3 + dy)], 0.5, "#8e2c2c")


@food
def shrimp(f):
    f.tube([(18.4, 5.6), (3.4, 2), (3, 20), (15.4, 18.6)], [3.6, 4, 3.6, 1.8], "#f08a62", gloss=0.7)
    for pts in ([(12.6, 3), (12.4, 8)], [(7.6, 4), (9.6, 8.6)], [(4.4, 8), (9, 10.4)], [(4, 13), (8.8, 12.4)], [(6.4, 18), (9.8, 14.4)], [(11, 20.4), (12, 16)]):
        f.stroke(pts, 0.45, "#c9543f")
    f.tube([(15, 18.6), (20.6, 15.4)], [1.2, 1.8, 0.6], "#e0603f")
    f.tube([(15, 18.6), (20.6, 21)], [1.2, 1.8, 0.6], "#e0603f")
    f.spot(18.6, 4.8, 0.8, 0.8, "#2b1a1a")
    f.tube([(20, 7), (21.6, 11)], [0.5], "#e0603f")


@food
def fish(f):
    f.face([(17, 12), (22, 6.6), (21, 12), (22, 17.4)], "#3f7396", (0.2, -0.2, 1))
    f.tube([(9, 7.4), (14, 3.8)], [2.2, 0.8], "#3f7396")
    f.ball(10.4, 12, 8.8, 5.8, "#5c96b8", gloss=0.9, sep=0.2)
    f.paint(f.y > 13.6 + 0.02 * (f.x - 10) ** 2, "#dbe7e6")
    f.stroke([(7.4, 7.6), (9.4, 12), (7.4, 16.4)], 0.45, "#34607e")
    f.spot(4.8, 10.8, 1.1, 1.1, "#ffffff")
    f.spot(4.6, 10.9, 0.6, 0.6, "#1d1c1a")


# ---- Dairy ----
@food
def cheese(f):
    f.face([(2, 12), (22, 12), (22, 20.6), (2, 20.6)], "#eeb02f", (0, 0.05, 1))
    f.face([(2, 12), (17, 4), (22, 12)], "#f9d768", (-0.3, -0.8, 0.6), sep=0)
    for x, y, r in ((7, 16.4, 1.9), (14, 14.6, 1.4), (17.6, 18, 1.7), (11.6, 19, 1)):
        f.spot(x, y, r, r, "#bd7a1c")
    f.spot(15.4, 8.8, 1.6, 0.9, "#dba032")


def cube(f, x, y, s, top, left, right):
    """An isometric block; (x, y) is its top corner."""
    h = s * 0.5
    f.face([(x, y + 2 * h), (x, y + 2 * h + s), (x - s, y + h + s), (x - s, y + h)], left, (-0.45, 0.0, 0.85))
    f.face([(x, y + 2 * h), (x, y + 2 * h + s), (x + s, y + h + s), (x + s, y + h)], right, (0.75, 0.25, 0.5), sep=0)
    f.face([(x, y), (x + s, y + h), (x, y + 2 * h), (x - s, y + h)], top, (-0.35, -0.7, 0.62), sep=0)


@food
def paneer(f):
    cube(f, 7, 9, 5.4, "#fdf6e4", "#f1e4c6", "#f1e4c6")
    cube(f, 17, 9, 5.4, "#fdf6e4", "#f1e4c6", "#f1e4c6")
    cube(f, 12, 2.4, 5.8, "#fffaf0", "#f4e8cd", "#f4e8cd")


@food
def butter(f):
    f.ball(12, 18.4, 10.4, 3.4, "#dfe8ec", gloss=0.4)
    f.face([(3.6, 11), (14, 13.4), (14, 19), (3.6, 16.4)], "#f4cf55", (-0.3, 0.1, 0.9))
    f.face([(14, 13.4), (20.6, 9.8), (20.6, 15.2), (14, 19)], "#e2b23c", (0.75, 0.2, 0.5), sep=0)
    f.face([(3.6, 11), (10.4, 7.4), (20.6, 9.8), (14, 13.4)], "#fbe588", (-0.3, -0.75, 0.6), sep=0)
    f.stroke([(9.6, 12.4), (9.6, 18)], 0.42, "#c9962c")


@food
def yogurt(f):
    bowl(f, "#fbf7ec", "#c7694a", "#efcfae")
    f.ball(12, 10, 5.4, 2.8, "#fffdf6", sep=0.12)
    f.ball(12.6, 7.6, 2.4, 1.9, "#fffdf6", sep=0.12)


@food
def milk(f):
    f.face([(5, 9.4), (15, 9.4), (15, 22), (5, 22)], "#f5f3ea", (-0.2, 0, 1))
    f.face([(15, 9.4), (19.6, 8), (19.6, 20.4), (15, 22)], "#cfd6da", (0.7, 0, 0.7), sep=0)
    f.face([(5, 9.4), (8, 4.6), (16.4, 4.6), (15, 9.4)], "#6fa3cf", (-0.2, -0.7, 0.7), sep=0)
    f.face([(16.4, 4.6), (19.6, 8), (15, 9.4)], "#4a7fae", (0.6, 0, 0.7), sep=0)
    f.face([(8, 2.4), (16.4, 2.4), (16.4, 4.8), (8, 4.8)], "#f5f3ea", (0, -0.2, 1), sep=0)
    f.paint((f.y > 14.4 + 0.8 * np.sin(f.x)) & (f.y < 18.6) & (f.x < 15), "#5b93c4")
    f.paint((f.y > 13.6) & (f.y < 17.4) & (f.x >= 15), "#3f719c")


# ---- Grains ----
@food
def rice(f):
    bowl(f, "#f4eedd")
    f.ball(12, 11.6, 8.8, 7, "#fbf7ea", sep=0, clip=lambda x, y: y < 13)
    for x, y in ((7, 9), (10, 6.6), (13.6, 8), (16.8, 9.6), (11, 11), (14.4, 11.6), (7.4, 12)):
        f.stroke([(x, y), (x + 1, y - 0.6)], 0.4, "#d8cba8")


@food
def noodles(f):
    bowl(f, "#d9863a", "#a8322a", "#f0c98a")
    for x in (5.6, 9.4, 13.2, 17):
        f.tube([(x - 1.6, 13), (x - 1, 6.4), (x + 2.4, 6.6), (x + 2.2, 13)], [1.15], "#f4d47e", sep=0.35)
    f.tube([(14, 12), (20.6, 1.8)], [0.75], "#c8874a")
    f.tube([(17, 12), (22, 3.4)], [0.75], "#c8874a")


@food
def pasta(f):
    for y0, c in ((0, "#efc462"), (6.4, "#f3cd72"), (12.8, "#e8b850")):
        f.tube([(3.4, 8 + y0), (20.6, 3.8 + y0)], [2.8], c, gloss=0.3, sep=0.4)
        f.ball(20, 4 + y0, 1.9, 2.5, "#f9e3a4", rot=-14, sep=0)
        f.ball(20.2, 4 + y0, 0.9, 1.4, "#9c6a28", rot=-14, sep=0)
        f.stroke([(5, 8.4 + y0), (17, 5.4 + y0)], 0.35, "#cf9a3a")


@food
def bread(f):
    f.face([(4.4, 9), (21, 9), (21, 21.4), (4.4, 21.4)], "#b9743a", (0.2, 0, 1))
    f.ball(9, 7.4, 4.8, 4.4, "#c9853f", sep=0)
    f.ball(16.8, 7.4, 4.8, 4.4, "#b9743a", sep=0)
    f.face([(4.2, 8.4), (17.6, 8.4), (17.6, 20.4), (4.2, 20.4)], "#f6dfae", (0, 0, 1), sep=0)
    f.ball(8, 8, 3.6, 3.2, "#f6dfae", sep=0)
    f.ball(14, 8, 3.6, 3.2, "#f6dfae", sep=0)
    f.face([(6, 8), (16, 8), (16, 19), (6, 19)], "#f9e8c2", (-0.2, -0.3, 1), sep=0)
    for x, y in ((8, 12), (12, 9.6), (14, 15), (9, 17)):
        f.spot(x, y, 0.55, 0.5, "#dcb878")


@food
def roti(f):
    for y, c in ((17, "#c98f4e"), (15.6, "#e8c184"), (13.8, "#c98f4e"), (12.4, "#e8c184"), (10.6, "#c98f4e")):
        f.disc(12, y, 10.2, 4.9, c, (0, 0.2, 1), sep=0)
    f.disc(12, 9.2, 10.2, 4.9, "#f0cf94", sep=0)
    for x, y, r in ((6.6, 8.6, 1.5), (12.4, 6.8, 1.3), (17, 9.6, 1.6), (10.6, 11.4, 1.3), (12.6, 9.2, 0.8)):
        f.spot(x, y, r, r * 0.55, "#a5642f")


@food
def flour(f):
    f.ball(12, 14.4, 9, 7.8, "#d9bd8c")
    f.face([(7, 5), (17, 5), (18, 10), (6, 10)], "#d9bd8c", (0, -0.1, 1), sep=0)
    f.ball(12, 4.8, 6, 2.6, "#fdf8ea", sep=0)
    f.stroke([(5.6, 8.6), (12, 10), (18.4, 8.6)], 0.7, "#96643a")
    f.tube([(12, 20), (12, 12.6)], [0.5], "#a8742c", sep=0)
    for y in (13.4, 15.4, 17.4):
        f.tube([(12, y + 1), (9.4, y - 0.6)], [0.8], "#c98f2e", sep=0)
        f.tube([(12, y + 1), (14.6, y - 0.6)], [0.8], "#c98f2e", sep=0)


@food
def oats(f):
    f.tube([(6, 22), (12, 14), (15, 3)], [0.7], "#b98a3a")
    for x, y, d in ((10, 16.4, -1), (12, 12.6, -1), (13.4, 8.8, -1), (11.6, 17.4, 1), (13.6, 13.4, 1), (15, 9.4, 1)):
        f.tube([(x, y), (x + 5 * d, y - 3.4)], [0.8, 2, 0.6], "#e6bd5a", sep=0.3)
    f.tube([(14.6, 7), (15.6, 1.8)], [1, 1.9, 0.6], "#e6bd5a")


# ---- Cupboard ----
@food
def sugar(f):
    cube(f, 7, 10, 5, "#ffffff", "#e6ecf0", "#e6ecf0")
    cube(f, 17, 10, 5, "#ffffff", "#e6ecf0", "#e6ecf0")
    cube(f, 12, 3.4, 5.4, "#ffffff", "#eef3f5", "#eef3f5")


@food
def honey(f):
    f.ball(12, 14.4, 9, 7.8, "#e59a22", gloss=1)
    f.face([(6.6, 6), (17.4, 6), (18.4, 9), (5.6, 9)], "#e59a22", (0, -0.2, 1), sep=0)
    f.can(5.6, 18.4, 2.6, 6.4, "#a8673a")
    f.face([(7.6, 12.4), (16.4, 12.4), (16.4, 18.4), (7.6, 18.4)], "#fbeec8", (0, 0, 1), sep=0.15)
    f.ball(12, 15.4, 2.6, 1.7, "#f2c12e", sep=0)
    f.stroke([(11.4, 13.8), (11.4, 17)], 0.4, "#4a3212")
    f.stroke([(13.2, 13.8), (13.2, 17)], 0.4, "#4a3212")


@food
def chocolate(f):
    f.face([(4, 2.4), (20, 2.4), (20, 21.6), (4, 21.6)], "#5f3822", (0, 0, 1))
    for r in range(3):
        for c in range(2):
            x, y = 5 + c * 7.4, 3.4 + r * 6
            f.face([(x, y), (x + 6.4, y), (x + 6.4, y + 5), (x, y + 5)], "#7d4b2c", (0, 0, 1), sep=0.3)
            f.paint((f.x > x) & (f.x < x + 6.4) & (f.y > y) & (f.y < y + 1), "#a86c42")
    f.face([(3, 14), (21, 13), (21, 22), (3, 22)], "#c94b3a", (-0.1, 0, 1))
    f.paint((f.y > 16.6) & (f.y < 19) & (f.x > 5) & (f.x < 19), "#f3cf7a")


def bottle(f, glass, cap, label, neck=5.0, mark=None):
    f.can(12 - neck / 2, 12 + neck / 2, 4, 11, glass, gloss=0.5)
    f.ball(12, 11.4, 6, 3.6, glass, sep=0, clip=lambda x, y: y < 12)
    f.can(6, 18, 11, 22, glass, gloss=0.5, sep=0)
    f.can(12 - neck / 2 - 0.5, 12 + neck / 2 + 0.5, 1.8, 4.8, cap)
    f.paint((f.y > 13) & (f.y < 19.6), label)
    if mark:
        f.spot(12, 16.4, 2, 1.8, mark)


@food
def oil(f):
    bottle(f, "#d9a52a", "#6b4a2a", "#f6ecc8", 4, "#6f8f35")


@food
def soysauce(f):
    bottle(f, "#4a2a22", "#c43a30", "#f3e2c0", 4, "#c43a30")


@food
def ketchup(f):
    bottle(f, "#cf3528", "#f3efe2", "#f7e8cc", 5, "#cf3528")


@food
def vinegar(f):
    bottle(f, "#b9d3c4", "#8a5a34", "#f4efdc", 4, "#7a9a58")


@food
def wine(f):
    bottle(f, "#3d5a35", "#8c2436", "#f1e4c8", 4, "#8c2436")


@food
def salt(f):
    f.can(6, 18, 8, 21.4, "#dfeaf0", gloss=0.5)
    f.paint(f.y > 13, "#fdfdfb")
    f.ball(12, 8, 6.4, 5.8, "#a9b4bc", gloss=1, sep=0.3, clip=lambda x, y: y < 8.6)
    for x, y in ((9.4, 5.4), (12, 4.4), (14.6, 5.4)):
        f.spot(x, y, 0.55, 0.55, "#4a4650")
    f.can(5.6, 18.4, 20.4, 22.2, "#a9b4bc", sep=0)


@food
def pepper(f):
    f.tube([(12, 20), (12, 9)], [6.4, 4, 5], "#8a5530", gloss=0.6)
    f.can(5.6, 18.4, 18.4, 22, "#74431f", gloss=0.4)
    f.ball(12, 7, 5, 3.6, "#a0683a", gloss=0.7)
    f.ball(12, 3, 1.6, 1.4, "#c9cfd2", gloss=1)


@food
def spice(f):
    f.ball(12, 19, 10.2, 3.2, "#8a5a34")
    f.tube([(12, 18), (12, 7)], [8.4, 6, 1.6], "#d8622a", sep=0.2)
    for x, y in ((9, 13), (13.6, 11), (15, 16), (10, 17), (12, 8.6), (7, 17)):
        f.spot(x, y, 0.55, 0.5, "#f2a94a")
    f.stroke([(2.4, 18.6), (12, 21.6), (21.6, 18.6)], 0.6, "#b9834e")


@food
def turmeric(f):
    f.ball(12, 19, 10.2, 3.2, "#8a5a34")
    f.tube([(12, 18), (12, 7)], [8.4, 6, 1.6], "#efb021", sep=0.2)
    for x, y in ((9, 13), (13.6, 11), (15, 16), (10, 17), (12, 8.6), (7, 17)):
        f.spot(x, y, 0.55, 0.5, "#ffdf7a")
    f.stroke([(2.4, 18.6), (12, 21.6), (21.6, 18.6)], 0.6, "#b9834e")


@food
def cinnamon(f):
    f.tube([(4, 7), (19, 17.4)], [2.6], "#a8632f")
    f.tube([(4.4, 17.6), (19.4, 6.6)], [2.6], "#bb7438", sep=0.45)
    f.ball(19.6, 6.4, 1.7, 2, "#7a4320", rot=-36, sep=0)
    f.stroke([(6, 17), (17, 8.8)], 0.4, "#8a4c24")
    f.tube([(9.4, 10), (14.6, 14.6)], [1.1], "#d8c08a", sep=0.2)


# ---- Liquids ----
@food
def water(f):
    f.tube([(12, 3), (12, 14.4)], [0.7, 4, 7.4], "#58a5d8", gloss=1.4)
    f.stroke([(7.6, 14), (8.4, 18), (11.4, 19.4)], 0.6, "#b9e2f6")


def cup(f, color, inside, saucer="#e6dcc6"):
    f.ball(12, 20, 10.2, 2.4, saucer)
    f.tube([(17, 9.6), (23.6, 9.4), (21, 16), (16, 16)], [1.1], color)
    f.ball(11, 9, 7.8, 11, color, gloss=0.6, clip=lambda x, y: y > 9)
    f.ball(11, 9, 7.8, 2.8, color, sep=0)
    f.ball(11, 9.2, 6.6, 1.9, inside, sep=0)
    for x in (8.6, 12.6):
        f.tube([(x, 5.6), (x + 1.4, 4), (x, 2)], [0.55], "#efe7d6", sep=0)


@food
def coffee(f):
    cup(f, "#f4ecdc", "#5a3420")


@food
def tea(f):
    cup(f, "#c8694c", "#d99a54")


@food
def stock(f):
    f.tube([(2.4, 13), (4.4, 13)], [1.4], "#4a4650")
    f.tube([(19.6, 13), (21.6, 13)], [1.4], "#4a4650")
    f.can(4, 20, 9, 21, "#8a919a", gloss=0.7)
    f.ball(12, 9, 8.2, 2.9, "#b4bcc4", sep=0)
    f.ball(12, 9.3, 7, 2.1, "#dc9440", sep=0)
    for x, y in ((8.6, 9.4), (12.6, 8.6), (15.4, 9.8)):
        f.spot(x, y, 0.8, 0.5, "#6f9a3a")
    for x in (9, 14):
        f.tube([(x, 5.6), (x + 1.4, 4), (x, 2)], [0.55], "#efe7d6", sep=0)


@food
def ice(f):
    cube(f, 12, 2, 9.6, "#e8f8fc", "#a9daec", "#7fc0dc")
    f.stroke([(5, 10), (5, 14)], 0.6, "#f4fcff")
    f.stroke([(8, 6.6), (12, 4.6)], 0.5, "#ffffff")


@food
def bowl_(f):
    bowl(f, "#8a5a34", "#b9773e", "#e6bd84")
    f.tube([(13, 11), (20.6, 2.6)], [1, 1.2], "#d9a864")
    f.ball(12, 11.8, 8.4, 2.3, "#c98f52", sep=0, clip=lambda x, y: y > 11.4)


def draw(name, angle=0.0):
    f = Food(angle)
    FOODS[name](f)
    return f.render()
