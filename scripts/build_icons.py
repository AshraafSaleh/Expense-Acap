"""Draws the app icons. Needs cairocffi (pip install cairocffi).

The splash screen puts icon-*.png on the manifest's background_color, so those files hold the circle
alone: a background of their own would show up there as a square.
"""
from math import radians
from pathlib import Path

import cairocffi as cairo

ICONS = Path(__file__).parent.parent / "icons"
TEAL, ORANGE, WHITE, MINT, NAVY = "157c7a", "fb942b", "ffffff", "86ddd4", "0d1b36"
ARCS = [(ORANGE, 180), (WHITE, 108), (MINT, 72)]  # Color and degrees: the 50/30/20 split.
GAP = 5  # Degrees between two arcs, the same as in the app.


def rgb(color):
    return [int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def draw_ring(context, size, diameter):
    """diameter is the ring's outer edge, as a share of the icon."""
    width = size * diameter * 0.111
    context.set_line_width(width)
    start = -90
    for color, degrees in ARCS:
        context.set_source_rgb(*rgb(color))
        context.arc(size / 2, size / 2, (size * diameter - width) / 2, radians(start), radians(start + degrees - GAP))
        context.stroke()
        start += degrees


def draw_plus(context, size):
    middle, arm = size / 2, size * 0.15
    context.set_source_rgb(*rgb(ORANGE))
    context.arc(middle, middle, size * 0.33, 0, radians(360))
    context.fill()
    context.set_source_rgb(*rgb(NAVY))
    context.set_line_width(size * 0.07)
    context.set_line_cap(cairo.LINE_CAP_ROUND)
    for dx, dy in ((arm, 0), (0, arm)):
        context.move_to(middle - dx, middle - dy)
        context.line_to(middle + dx, middle + dy)
        context.stroke()


def save(name, size, draw, background=None):
    surface = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size)
    context = cairo.Context(surface)
    if background:
        context.set_source_rgb(*rgb(background))
        context.paint()
    draw(context)
    surface.write_to_png(str(ICONS / name))


if __name__ == "__main__":
    for size in (192, 512):
        save(f"icon-{size}.png", size, lambda context, size=size: draw_ring(context, size, 0.92))
    save("maskable-512.png", 512, lambda context: draw_ring(context, 512, 0.6), TEAL)
    save("tab-96.png", 96, lambda context: draw_ring(context, 96, 0.78), TEAL)
    save("add-96.png", 96, lambda context: draw_plus(context, 96), TEAL)
