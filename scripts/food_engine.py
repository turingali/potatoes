"""A tiny pixel-art renderer: shapes with surface normals, one fixed lamp, snapped to short palettes.

Foods are described as solids (ellipsoids, tubes, flat faces) plus paint. Every pixel keeps the
normal of the surface it shows, so the same description can be turned to any angle and re-lit;
the light stays put while the food tumbles. Nothing here runs in the app.
"""
import math

import numpy as np

N = 24  # foods are N x N pixels; the cauldron uses a bigger grid at the same pixel size
LAMP = np.array([-0.50, -0.68, 0.62])
LAMP = LAMP / np.linalg.norm(LAMP)
HALF = LAMP + np.array([0, 0, 1.0])
HALF = HALF / np.linalg.norm(HALF)
INK = np.array([43, 24, 22], float)
COOL = np.array([62, 28, 66], float)
WARM = np.array([255, 244, 190], float)


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)


def ramp(h):
    """Five steps, dark to light. Shadows lean cool, lights lean warm, like painted pixel art."""
    c = rgb(h)
    mix = lambda a, b, t: a * (1 - t) + b * t
    return np.stack([mix(c * 0.62, COOL, 0.30), mix(c * 0.82, COOL, 0.10), c, mix(c, WARM, 0.28), mix(c, WARM, 0.58)])


def grow(m):
    g = m.copy()
    g[1:] |= m[:-1]
    g[:-1] |= m[1:]
    g[:, 1:] |= m[:, :-1]
    g[:, :-1] |= m[:, 1:]
    return g


class Food:
    def __init__(self, angle=0.0, size=N):
        N = self.n = size
        a = math.radians(angle)
        self.cos, self.sin = math.cos(a), math.sin(a)
        ys, xs = np.mgrid[0:N, 0:N] + 0.5
        dx, dy = xs - N / 2, ys - N / 2
        self.x = self.cos * dx + self.sin * dy + N / 2
        self.y = -self.sin * dx + self.cos * dy + N / 2
        self.on = np.zeros((N, N), bool)
        self.normal = np.zeros((N, N, 3))
        self.ramp = np.zeros((N, N, 5, 3))
        self.gloss = np.zeros((N, N))
        self.shade = np.zeros((N, N))

    # -- geometry -------------------------------------------------------------------------
    def _put(self, mask, normal, color, gloss, sep):
        if sep:  # contact shadow on whatever this sits against
            self.shade[grow(mask) & ~mask & self.on] += sep
        n = np.empty_like(normal)
        n[..., 0] = self.cos * normal[..., 0] - self.sin * normal[..., 1]
        n[..., 1] = self.sin * normal[..., 0] + self.cos * normal[..., 1]
        n[..., 2] = normal[..., 2]
        self.normal[mask] = n[mask]
        self.ramp[mask] = ramp(color)
        self.gloss[mask] = gloss
        self.shade[mask] = 0
        self.on |= mask
        return self

    def in_ellipse(self, cx, cy, rx, ry, rot=0):
        a = math.radians(rot)
        dx, dy = self.x - cx, self.y - cy
        u = (math.cos(a) * dx + math.sin(a) * dy) / rx
        v = (-math.sin(a) * dx + math.cos(a) * dy) / ry
        return u, v, u * u + v * v

    def in_poly(self, pts):
        inside = np.zeros((self.n, self.n), bool)
        for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
            if y0 == y1:
                continue
            hit = (self.y > min(y0, y1)) & (self.y <= max(y0, y1))
            inside ^= hit & (self.x < (self.y - y0) * (x1 - x0) / (y1 - y0) + x0)
        return inside

    def ball(self, cx, cy, rx, ry, color, rot=0, gloss=0.0, sep=0.3, clip=None):
        u, v, d = self.in_ellipse(cx, cy, rx, ry, rot)
        mask = d <= 1
        if clip is not None:
            mask &= clip(self.x, self.y)
        a = math.radians(rot)
        n = np.stack([math.cos(a) * u - math.sin(a) * v, math.sin(a) * u + math.cos(a) * v,
                      np.sqrt(np.clip(1 - d, 0, 1))], -1)
        return self._put(mask, n, color, gloss, sep)

    def _path(self, pts):
        p = np.array(pts, float)
        t = np.linspace(0, 1, 40)[:, None]
        if len(p) == 2:
            return p[0] * (1 - t) + p[1] * t
        if len(p) == 3:
            return p[0] * (1 - t) ** 2 + 2 * p[1] * t * (1 - t) + p[2] * t ** 2
        return p[0] * (1 - t) ** 3 + 3 * p[1] * t * (1 - t) ** 2 + 3 * p[2] * t ** 2 * (1 - t) + p[3] * t ** 3

    def in_tube(self, pts, radii):
        path = self._path(pts)
        r = np.interp(np.linspace(0, 1, 40), np.linspace(0, 1, len(radii)), radii)
        dx = (self.x[..., None] - path[:, 0]) / r
        dy = (self.y[..., None] - path[:, 1]) / r
        d = dx * dx + dy * dy
        i = d.argmin(-1)[..., None]
        pick = lambda q: np.take_along_axis(q, i, -1)[..., 0]
        return pick(dx), pick(dy), pick(d)

    def tube(self, pts, radii, color, gloss=0.0, sep=0.3, clip=None):
        """A bezier (2-4 points) swept with a varying radius: chillies, stalks, bones, noodles."""
        u, v, d = self.in_tube(pts, radii)
        mask = d <= 1
        if clip is not None:
            mask &= clip(self.x, self.y)
        return self._put(mask, np.stack([u, v, np.sqrt(np.clip(1 - d, 0, 1))], -1), color, gloss, sep)

    def face(self, pts, color, n=(0, 0, 1), gloss=0.0, sep=0.3):
        """A flat face pointing along n."""
        n = np.array(n, float)
        return self._put(self.in_poly(pts), np.broadcast_to(n / np.linalg.norm(n), (self.n, self.n, 3)), color, gloss, sep)

    def disc(self, cx, cy, rx, ry, color, n=(-0.25, -0.6, 0.75), sep=0.3):
        """A flat round top seen at an angle: flatbreads, soup, saucers."""
        n = np.array(n, float)
        return self._put(self.in_ellipse(cx, cy, rx, ry)[2] <= 1,
                         np.broadcast_to(n / np.linalg.norm(n), (self.n, self.n, 3)), color, 0, sep)

    def can(self, x0, x1, y0, y1, color, gloss=0.0, sep=0.3):
        """An upright cylinder: bottles, jars, glasses."""
        u = (self.x - (x0 + x1) / 2) / ((x1 - x0) / 2)
        mask = (np.abs(u) <= 1) & (self.y >= y0) & (self.y <= y1)
        z = np.sqrt(np.clip(1 - u * u, 0, 1))
        return self._put(mask, np.stack([u, np.full_like(u, -0.25), z], -1), color, gloss, sep)

    # -- paint: new colour, same surface ----------------------------------------------------
    def paint(self, mask, color, gloss=None, shade=0.0):
        mask = mask & self.on
        self.ramp[mask] = ramp(color)
        if gloss is not None:
            self.gloss[mask] = gloss
        self.shade[mask] += shade
        return self

    def spot(self, cx, cy, rx, ry, color, rot=0, **k):
        return self.paint(self.in_ellipse(cx, cy, rx, ry, rot)[2] <= 1, color, **k)

    def stroke(self, pts, r, color, **k):
        return self.paint(self.in_tube(pts, r if isinstance(r, list) else [r])[2] <= 1, color, **k)

    # -- light ----------------------------------------------------------------------------
    def render(self, outline=True):
        n = self.normal
        light = np.clip(n @ LAMP, 0, 1) + 0.10 * np.clip(n[..., 1], 0, 1) - self.shade
        step = np.digitize(light, [0.16, 0.42, 0.80, 0.955])
        step[(self.gloss > 0) & ((n @ HALF) > 1 - 0.06 * self.gloss)] = 4
        out = np.zeros((self.n, self.n, 4), np.uint8)
        yy, xx = np.mgrid[0:self.n, 0:self.n]
        out[..., :3] = np.clip(self.ramp[yy, xx, step], 0, 255)
        shiny = (self.gloss >= 1) & ((n @ HALF) > 1 - 0.022 * self.gloss) & self.on
        out[shiny, :3] = (255, 252, 240)
        out[..., 3] = np.where(self.on, 255, 0)
        if outline:
            edge = grow(self.on) & ~self.on
            for y, x in zip(*np.nonzero(edge)):
                near = [self.ramp[j, i, 0] for j, i in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1))
                        if 0 <= j < self.n and 0 <= i < self.n and self.on[j, i]]
                out[y, x, :3] = np.mean(near, 0) * 0.45 + INK * 0.55
                out[y, x, 3] = 255
        out[~(out[..., 3] > 0)] = 0
        return out
