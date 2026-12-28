"""Draws the app icons. Needs cairocffi (pip install cairocffi).

The splash screen puts icon-*.png on the manifest's background_color, so those files hold the moon
alone: a background of their own would show up there as a square.
"""
from math import pi, radians, sin
from pathlib import Path

import cairocffi as cairo

ICONS = Path(__file__).parent.parent / "icons"
TEAL, DEEP, ORANGE, NAVY = "157c7a", "0b4352", "fb942b", "0d1b36"
MOON_DARK, CRATER = "0f5e61", "f08a20"
LIT = 0.9  # The share of the moon that is lit.
CRATERS = [(-0.4, -0.52, 0.16), (-0.6, 0.38, 0.11), (0.2, 0.55, 0.18), (0.12, -0.16, 0.1)]  # x, y and radius, in moon radii.


def rgb(color):
    return [int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def fill_circle(context, x, y, radius, color):
    context.set_source_rgb(*rgb(color))
    context.arc(x, y, radius, 0, 2 * pi)
    context.fill()


def draw_moon(context, x, y, radius):
    """The same shape as in js/scene/moon-shape.js: half a disc, plus half an ellipse."""
    fill_circle(context, x, y, radius, MOON_DARK)
    context.save()
    context.translate(x, y)
    context.scale(radius, radius)
    context.arc(0, 0, 1, pi / 2, 3 * pi / 2)
    context.save()
    context.scale(2 * LIT - 1, 1)
    context.arc(0, 0, 1, -pi / 2, pi / 2)
    context.restore()
    context.clip()
    context.set_source_rgb(*rgb(ORANGE))
    context.paint()
    for crater in CRATERS:
        fill_circle(context, *crater, CRATER)
    context.restore()


def draw_moonrise(context, size, diameter):
    """The moon over the sea, for icons that fill their whole square."""
    draw_moon(context, size / 2, size * 0.45, size * diameter / 2)
    context.set_source_rgb(*rgb(DEEP))
    context.move_to(0, size)
    for x in range(size + 1):
        context.line_to(x, size * (0.655 + 0.018 * sin(x / size * 2 * pi * 1.5)))
    context.line_to(size, size)
    context.fill()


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
        save(f"icon-{size}.png", size, lambda context, size=size: draw_moon(context, size / 2, size / 2, size * 0.46))
    save("maskable-512.png", 512, lambda context: draw_moonrise(context, 512, 0.52), TEAL)
    save("tab-96.png", 96, lambda context: draw_moonrise(context, 96, 0.66), TEAL)
    save("add-96.png", 96, lambda context: draw_plus(context, 96), TEAL)
