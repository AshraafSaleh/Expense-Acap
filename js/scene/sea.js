/** Draws the water: one canvas behind the bubbles, and a thin tint in front of them. */

const MAX_DENSITY = 2; // Device pixels per CSS pixel.
const GLINTS = 9;
const FAR_WAVE = { rise: 9, shift: 70, opacity: 0.45 };
const TINT = 0.1;

export class Sea {
  #back;
  #front;
  #colors = {};
  #width = 0;
  #height = 0;

  constructor(back, front) {
    this.#back = back.getContext('2d');
    this.#front = front.getContext('2d');
  }

  resize({ width, height }) {
    this.#width = width;
    this.#height = height;
    const density = Math.min(MAX_DENSITY, devicePixelRatio);
    for (const context of [this.#back, this.#front]) {
      context.canvas.width = Math.round(width * density);
      context.canvas.height = Math.round(height * density);
      context.setTransform(density, 0, 0, density, 0, 0);
    }
    this.readColors();
  }

  /** The colours are defined once, in the CSS, and change with the phone's theme. */
  readColors() {
    const style = getComputedStyle(this.#back.canvas);
    this.#colors = { sea: style.getPropertyValue('--sea'), moon: style.getPropertyValue('--orange') };
  }

  draw({ water, drops, moon }, seconds) {
    for (const context of [this.#back, this.#front]) {
      context.clearRect(0, 0, this.#width, this.#height);
      context.fillStyle = this.#colors.sea;
    }
    const near = (x) => water.levelAt(x);
    const far = (x) => 2 * water.surface - water.levelAt(this.#width - x + FAR_WAVE.shift) - FAR_WAVE.rise;
    this.#fillBelow(this.#back, far, FAR_WAVE.opacity);
    this.#fillBelow(this.#back, near, 1);
    this.#drawGlints(moon, near, seconds);
    this.#fillBelow(this.#front, near, TINT);
    this.#drawDrops(drops);
  }

  #fillBelow(context, levelAt, opacity) {
    context.globalAlpha = opacity;
    context.beginPath();
    context.moveTo(0, this.#height);
    for (let x = 0; x <= this.#width + 6; x += 6) context.lineTo(x, levelAt(x));
    context.lineTo(this.#width + 6, this.#height);
    context.fill();
    context.globalAlpha = 1;
  }

  /** The moon's light on the water, in strokes that get shorter and fainter with depth. */
  #drawGlints(moon, levelAt, seconds) {
    const context = this.#back;
    context.fillStyle = this.#colors.moon;
    for (let i = 0; i < GLINTS; i += 1) {
      const depth = i / GLINTS;
      const wobble = Math.sin(seconds * (1.3 + i * 0.21) + i * 1.9);
      const width = moon.radius * (1.15 - depth * 0.85) * (0.8 + 0.2 * wobble);
      const x = moon.x + wobble * 7 * (1 + depth);
      const y = levelAt(x) + 9 + i * (7 + i * 1.25);
      context.globalAlpha = 0.62 * (1 - depth);
      context.beginPath();
      context.roundRect(x - width / 2, y, width, 3.5, 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  #drawDrops(drops) {
    const context = this.#front;
    for (const { x, y, radius } of drops) {
      context.beginPath();
      context.arc(x, y, radius, 0, 2 * Math.PI);
      context.fill();
    }
  }
}
