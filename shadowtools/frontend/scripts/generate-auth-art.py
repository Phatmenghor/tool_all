"""Draws the original flowing-smoke artwork behind the sign-in screens (standard library only).

Usage: python generate-auth-art.py out.ppm
The PPM is then converted to WebP with ffmpeg (see public/images/auth).
"""
import math
import random
import sys

W, H = 960, 600
random.seed(11)
LATTICE = [random.random() for _ in range(256 * 256)]


def noise(x, y):
    xi, yi = math.floor(x), math.floor(y)
    fx, fy = x - xi, y - yi
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    x0, x1, y0, y1 = xi & 255, (xi + 1) & 255, (yi & 255) << 8, ((yi + 1) & 255) << 8
    top = LATTICE[y0 + x0] + (LATTICE[y0 + x1] - LATTICE[y0 + x0]) * fx
    bottom = LATTICE[y1 + x0] + (LATTICE[y1 + x1] - LATTICE[y1 + x0]) * fx
    return top + (bottom - top) * fy


def fbm(x, y, octaves=4):
    total, amp = 0.0, 0.5
    for _ in range(octaves):
        total += amp * noise(x, y)
        x, y, amp = x * 2.03 + 7.1, y * 2.03 + 3.7, amp * 0.5
    return total


BASE = (5, 10, 32)
# (offset across the flow, width, colour, strength, noise seed)
RIBBONS = [
    (0.00, 0.085, (20, 90, 255), 1.05, 0.0),
    (-0.07, 0.035, (40, 205, 255), 0.95, 5.0),
    (0.10, 0.060, (118, 72, 245), 0.90, 9.0),
    (0.22, 0.040, (60, 50, 200), 0.75, 13.0),
    (-0.16, 0.050, (26, 60, 220), 0.70, 21.0),
]


def pixel(u, v):
    # turbulent warp: two stages of noise bend the ribbons into curls
    wx, wy = fbm(u * 2.6, v * 2.6), fbm(u * 2.6 + 5.2, v * 2.6 + 1.3)
    qx = u + 0.55 * (wx - 0.47)
    qy = v + 0.55 * (wy - 0.47)
    qx += 0.16 * (fbm(qx * 7 + 2.0, qy * 7) - 0.47)
    qy += 0.16 * (fbm(qx * 7, qy * 7 + 8.0) - 0.47)
    # flow runs from the lower left to the upper right
    across = (qy - (1.04 - 0.84 * qx)) * 0.78
    colour = [float(c) for c in BASE]
    for offset, width, tint, strength, seed in RIBBONS:
        d = (across - offset - 0.07 * math.sin(qx * 8 + seed)) / (width * 1.3)
        if d * d > 9:
            continue
        body = math.exp(-d * d) * strength
        strands = 1.0 - abs(2.0 * fbm(qx * 9 + seed, qy * 14 + seed, 5) - 0.94)
        density = body * (0.18 + 1.35 * max(0.0, strands - 0.45) ** 1.6 * 2.1)
        highlight = max(0.0, density - 0.62) * 0.9
        for i in range(3):
            colour[i] += (tint[i] - colour[i]) * min(1.0, density) + (235 - colour[i]) * min(0.55, highlight) * (i + 1) / 3
    # keep the upper left calm for the headline
    calm = max(0.0, 1.0 - math.hypot((u - 0.16) / 0.55, (v / 0.62 - 0.55)))
    fade = 1.0 - 0.75 * min(1.0, calm * 1.6)
    glow = fbm(u * 1.7 + 31, v * 1.7 + 11) - 0.42
    out = []
    for i, c in enumerate(colour):
        value = BASE[i] + (c - BASE[i]) * fade + max(0.0, glow) * (10, 12, 55)[i]
        out.append(max(0, min(255, int(value + random.random() - 0.5))))
    return out


def main(path):
    data = bytearray()
    for y in range(H):
        for x in range(W):
            data += bytes(pixel(x / W, y / H))
    with open(path, "wb") as fh:
        fh.write(b"P6\n%d %d\n255\n" % (W, H))
        fh.write(data)


if __name__ == "__main__":
    main(sys.argv[1])
