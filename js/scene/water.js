/** The water's surface as a row of springs. Pure maths: no page access, so it can be tested. */

const COLUMNS = 48;
const TENSION = 38; // Pulls a column back to rest.
const DAMPING = 2.2;
const SPREAD = 900; // How strongly a column drags its neighbours along.
const SWELL = [
  { height: 3.2, length: 260, speed: 1.1 },
  { height: 1.8, length: 118, speed: -1.7 },
];
const TILT_EASE = 9; // Per second.
const SLOSH = 0.25; // Slope for each metre per second that the phone gains.
const STEEPEST = 0.3;

export class Water {
  #offsets = new Float64Array(COLUMNS);
  #speeds = new Float64Array(COLUMNS);
  #time = 0;
  #slope = 0;
  slopeTarget = 0; // Pixels down per pixel to the right. Follows how the phone is held.

  constructor({ width, surface }) {
    this.resize({ width, surface });
  }

  resize({ width, surface }) {
    this.width = width;
    this.surface = surface;
  }

  /** The height of the surface at x. Smaller is higher, as everywhere on a screen. */
  levelAt(x) {
    const place = Math.min(COLUMNS - 1, Math.max(0, (x / this.width) * (COLUMNS - 1)));
    const left = Math.floor(place);
    const right = Math.min(COLUMNS - 1, left + 1);
    const offset = this.#offsets[left] + (this.#offsets[right] - this.#offsets[left]) * (place - left);
    const swell = SWELL.reduce((sum, { height, length, speed }) => (
      sum + height * Math.sin((x / length) * 2 * Math.PI + this.#time * speed)), 0);
    return this.surface + offset + swell + this.#slope * (x - this.width / 2);
  }

  /** Pushes the water within radius of x. A positive speed pushes it down. */
  push(x, radius, speed) {
    const spacing = this.width / (COLUMNS - 1);
    for (let i = 0; i < COLUMNS; i += 1) {
      const distance = Math.abs(i * spacing - x) / radius;
      if (distance < 1) this.#speeds[i] += speed * (1 - distance * distance);
    }
  }

  /** The phone moved sideways, so the water piles up on the side it came from. */
  slosh(speed) {
    this.#slope = Math.min(STEEPEST, Math.max(-STEEPEST, this.#slope + speed * SLOSH));
  }

  step(seconds) {
    this.#time += seconds;
    this.#slope += (this.slopeTarget - this.#slope) * Math.min(1, TILT_EASE * seconds);
    const before = Float64Array.from(this.#offsets);
    for (let i = 0; i < COLUMNS; i += 1) {
      const left = before[Math.max(0, i - 1)];
      const right = before[Math.min(COLUMNS - 1, i + 1)];
      const pull = SPREAD * (left + right - 2 * before[i]) - TENSION * before[i] - DAMPING * this.#speeds[i];
      this.#speeds[i] += pull * seconds;
      this.#offsets[i] += this.#speeds[i] * seconds;
    }
  }
}
