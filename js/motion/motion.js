/** Small helpers that every animation shares. */

const still = matchMedia('(prefers-reduced-motion: reduce)');

/** True when the phone is set to remove animations. */
export const prefersStill = () => still.matches;

/** A short vibration, on phones that allow it. */
export function buzz(pattern = 12) {
  navigator.vibrate?.(pattern);
}

export const SPRING = 'linear(0, .009, .035 2.1%, .141, .281 6.7%, .723 12.9%, .938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, .991, .977 51%, .974 53.8%, .975 57.1%, .997 69.8%, 1.003 76.9%, 1.004 83.8%, 1)';
export const EASE_OUT = 'cubic-bezier(.16, 1, .3, 1)';

/** Speed of a pointer in pixels per millisecond, taken from its last moves. */
export class PointerSpeed {
  #moves = [];

  add({ clientX, clientY, timeStamp }) {
    this.#moves.push({ x: clientX, y: clientY, at: timeStamp });
    this.#moves = this.#moves.filter((move) => timeStamp - move.at < 60);
  }

  /** Zero when the finger rested before it was lifted. */
  read(now) {
    const first = this.#moves.at(0);
    const last = this.#moves.at(-1);
    if (!first || now - last.at > 50 || last.at === first.at) return { x: 0, y: 0 };
    const time = last.at - first.at;
    return { x: (last.x - first.x) / time, y: (last.y - first.y) / time };
  }
}
