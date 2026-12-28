/** Bubbles that float, sink, collide and can be thrown. Pure maths: no page access, so it can be tested. */
import { Water } from './water.js';

const STEP = 1 / 120; // Seconds. A fixed step gives the same motion on every screen.
const MAX_CATCH_UP = 1 / 20; // After a pause, continue instead of racing to catch up.
const GRAVITY = 1500; // Pixels per second, per second.
const SIDEWAYS = 2.4; // Stronger than real gravity, so that a small tilt is enough.
const LEVEL_ENOUGH = 0.04; // Radians. A hand is never perfectly level.
const JOLT = 650; // Pixels per second, for each metre per second that the phone itself gains.
const WATER_DRAG = 3.4;
const SIDEWAYS_DRAG = 1.4; // Bubbles glide along the surface more easily than they bob.
const AIR_DRAG = 0.25;
const BOUNCE = 0.45;
const GENTLE = 90; // Pixels per second. Slower contacts do not bounce, so bubbles can lean on each other calmly.
const CONTACT_ROUNDS = 4; // Pushing one bubble away can press it against the next, so contacts are solved together.
const SLIP_SPEED = 360; // Pixels per second, for a bubble squeezed against the edge.
const MAX_SPEED = 2400;
const GROWTH = 5; // Per second: how fast a bubble reaches its size.
const WAKE = 5; // How hard a moving bubble drags the surface.
const SPLASH_SPEED = 230; // Slower than this enters the water without a splash.
const MAX_DROPS = 60;

const DEPTH_WHEN_FULL = 0.56; // The share of a bubble under water while all its money is left,
const DEPTH_WHEN_EMPTY = 0.9; // and when nothing is left.
const SINKING_LIFT = 0.7; // Below 1 the water cannot carry it.

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** Upward push for the money left. Overspending makes a bubble too heavy to float. */
export function liftFor({ share, isOver }) {
  if (isOver) return SINKING_LIFT;
  return 1 / (DEPTH_WHEN_EMPTY + (DEPTH_WHEN_FULL - DEPTH_WHEN_EMPTY) * share);
}

/** Sizes bubbles by area, so twice the budget is twice the area, and makes them fit side by side. */
export function bubbleRadii(budgets, width, { min = 43, max = 74, fill = 0.88 } = {}) {
  const weights = budgets.map((budget) => Math.sqrt(Math.max(0, budget)));
  const room = (width * fill) / 2;
  let scale = room / Math.max(1, weights.reduce((sum, weight) => sum + weight, 0));
  const sizes = () => weights.map((weight) => clamp(weight * scale, min, max));
  // Bubbles held at the smallest size take room from the others.
  while (sizes().reduce((sum, radius) => sum + radius, 0) > room && sizes().some((radius) => radius > min)) scale *= 0.98;
  return sizes();
}

export class World {
  bodies = [];
  drops = [];
  #tilt = 0;
  #spare = 0;

  /** moon is a circle that stops bubbles coming up from below. */
  constructor({ width, height, surface, moon, random = Math.random }) {
    this.random = random;
    this.water = new Water({ width, surface });
    this.resize({ width, height, surface, moon });
  }

  resize({ width, height, surface, moon }) {
    Object.assign(this, { width, height, moon });
    this.water.resize({ width, surface });
  }

  add({ id, radius, lift, x }) {
    const body = { id, x, y: this.water.surface, vx: 0, vy: 0, radius, targetRadius: radius, lift, isHeld: false, heldAt: null };
    this.bodies.push(body);
    return body;
  }

  /** A finger takes the bubble to this place. Until release it follows the finger and pushes the others aside. */
  hold(body, place) {
    Object.assign(body, { isHeld: true, heldAt: place });
  }

  /** The bubble leaves the finger at the finger's speed. */
  release(body, { vx, vy }) {
    Object.assign(body, { isHeld: false, heldAt: null, vx, vy });
  }

  /** angle is how far the phone leans to the right, in radians. */
  tilt(angle) {
    const beyondLevel = Math.sign(angle) * Math.max(0, Math.abs(angle) - LEVEL_ENOUGH);
    this.#tilt = clamp(beyondLevel, -0.5, 0.5);
    this.water.slopeTarget = -Math.tan(this.#tilt) * 0.3;
  }

  /** The phone itself gained this speed, in metres per second. Everything in it stays behind. */
  jolt(right, up) {
    this.water.slosh(right);
    for (const body of this.bodies.filter(({ isHeld }) => !isHeld)) {
      body.vx -= right * JOLT;
      body.vy += up * JOLT;
    }
  }

  splash(x, speed) {
    const strength = Math.min(1, Math.abs(speed) / 900);
    this.water.push(x, 46, speed * 0.35);
    const count = Math.round(5 + strength * 13);
    for (let i = 0; i < count && this.drops.length < MAX_DROPS; i += 1) {
      this.drops.push({
        x: x + (this.random() - 0.5) * 50,
        y: this.water.levelAt(x) - 2,
        vx: (this.random() - 0.5) * 340,
        vy: -(160 + this.random() * 420 * strength),
        radius: 1.5 + this.random() * 3.5,
      });
    }
  }

  advance(seconds) {
    this.#spare += Math.min(seconds, MAX_CATCH_UP);
    for (; this.#spare >= STEP; this.#spare -= STEP) {
      for (const body of this.bodies) if (body.isHeld) followFinger(body, Math.floor(this.#spare / STEP));
      this.#step();
    }
  }

  /** Runs ahead until everything is still, for a screen without motion. */
  settle() {
    for (let i = 0; i < 6 / STEP; i += 1) this.#step();
    this.drops = [];
  }

  #step() {
    this.water.step(STEP);
    for (const body of this.bodies) this.#moveBody(body);
    for (let round = 0; round < CONTACT_ROUNDS; round += 1) this.#solveContacts();
    this.#moveDrops();
  }

  #solveContacts() {
    this.bodies.forEach((body, i) => this.bodies.slice(i + 1).forEach((other) => collide(body, other)));
    for (const body of this.bodies) this.#keepInside(body);
    const held = this.bodies.find((body) => body.isHeld);
    if (held) for (const body of this.bodies) if (body !== held && this.#isSqueezed(body, held)) this.#slipOut(body, held);
  }

  #isSqueezed(body, held) {
    const isAtEdge = body.x <= body.radius + 1 || body.x >= this.width - body.radius - 1;
    return isAtEdge && Math.hypot(body.x - held.x, body.y - held.y) < body.radius + held.radius;
  }

  /** The bubble slides out over the held one, or under it if it is already low. Until it is out, the held one waits. */
  #slipOut(body, held) {
    const reach = body.radius + held.radius;
    const isLow = body.y - held.y > reach * 0.35;
    body.vy = isLow ? Math.max(body.vy, SLIP_SPEED) : Math.min(body.vy, -SLIP_SPEED);
    const dx = held.x - body.x;
    const dy = held.y - body.y;
    const distance = Math.hypot(dx, dy) || 1;
    held.x += (dx / distance) * (reach - distance);
    held.y += (dy / distance) * (reach - distance);
  }

  #moveBody(body) {
    body.radius += (body.targetRadius - body.radius) * GROWTH * STEP;
    if (body.isHeld) return;
    const level = this.water.levelAt(body.x);
    const depth = clamp((body.y + body.radius - level) / (2 * body.radius), 0, 1);
    const wasAbove = body.y < level;
    body.vy += GRAVITY * (1 - depth * body.lift) * STEP;
    body.vx += GRAVITY * SIDEWAYS * Math.sin(this.#tilt) * STEP;
    const slowing = Math.exp(-(AIR_DRAG + WATER_DRAG * depth) * STEP);
    const gliding = Math.exp(-(AIR_DRAG + SIDEWAYS_DRAG * depth) * STEP);
    body.vx = clamp(body.vx * gliding, -MAX_SPEED, MAX_SPEED);
    body.vy = clamp(body.vy * slowing, -MAX_SPEED, MAX_SPEED);
    body.x += body.vx * STEP;
    body.y += body.vy * STEP;
    if (depth > 0 && depth < 1) this.water.push(body.x, body.radius, body.vy * depth * (1 - depth) * WAKE * STEP);
    const isAbove = body.y < level;
    if (wasAbove !== isAbove && Math.abs(body.vy) > SPLASH_SPEED) this.splash(body.x, body.vy);
  }

  #keepInside(body) {
    const { radius } = body;
    if (!body.isHeld) this.#bounceOffMoon(body);
    if (body.x < radius || body.x > this.width - radius) {
      const isLeaving = (body.x < radius) === (body.vx > 0);
      body.x = clamp(body.x, radius, this.width - radius);
      if (!isLeaving) body.vx *= -bounceAt(body.vx);
    }
    if (body.y < radius) {
      body.y = radius;
      if (body.vy < 0) body.vy *= -bounceAt(body.vy);
    }
    if (body.y > this.height - radius) {
      body.y = this.height - radius;
      if (body.vy > 0) body.vy *= -bounceAt(body.vy) * 0.5;
    }
  }

  /** Only from below: a bubble thrown past the moon falls in front of it, and can never get stuck on top. */
  #bounceOffMoon(body) {
    if (body.vy >= 0 || body.y < this.moon.y + this.moon.radius) return;
    const dx = body.x - this.moon.x;
    const dy = body.y - this.moon.y;
    const distance = Math.hypot(dx, dy) || 1;
    const overlap = this.moon.radius + body.radius - distance;
    if (overlap <= 0) return;
    const [nx, ny] = [dx / distance, dy / distance];
    body.x += nx * overlap * 0.3;
    body.y += ny * overlap * 0.3;
    const speed = body.vx * nx + body.vy * ny;
    if (speed >= 0) return;
    body.vx -= (1 + BOUNCE) * speed * nx;
    body.vy -= (1 + BOUNCE) * speed * ny;
  }

  #moveDrops() {
    for (const drop of this.drops) {
      drop.vy += GRAVITY * STEP;
      drop.x += drop.vx * STEP;
      drop.y += drop.vy * STEP;
    }
    this.drops = this.drops.filter((drop) => drop.vy < 0 || drop.y < this.water.levelAt(drop.x));
  }
}

const bounceAt = (speed) => (Math.abs(speed) < GENTLE ? 0 : BOUNCE);

/** Spreads the way to the finger over the steps left in this frame, so the others are pushed, not hit. */
function followFinger(body, stepsLeft) {
  const dx = (body.heldAt.x - body.x) / stepsLeft;
  const dy = (body.heldAt.y - body.y) / stepsLeft;
  Object.assign(body, { x: body.x + dx, y: body.y + dy, vx: dx / STEP, vy: dy / STEP });
}

/** Pushes two overlapping bubbles apart. A held one does not give way, and does not bounce the other off. */
function collide(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy) || 1;
  const overlap = a.radius + b.radius - distance;
  if (overlap <= 0) return;
  const [nx, ny] = [dx / distance, dy / distance];
  const giveA = a.isHeld ? 0 : 1 / (a.radius * a.radius);
  const giveB = b.isHeld ? 0 : 1 / (b.radius * b.radius);
  const give = giveA + giveB;
  if (give === 0) return;
  a.x -= (nx * overlap * giveA) / give;
  a.y -= (ny * overlap * giveA) / give;
  b.x += (nx * overlap * giveB) / give;
  b.y += (ny * overlap * giveB) / give;
  const speed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (speed >= 0) return;
  const bounce = a.isHeld || b.isHeld ? 0 : bounceAt(speed);
  const push = (-(1 + bounce) * speed) / give;
  a.vx -= push * nx * giveA;
  a.vy -= push * ny * giveA;
  b.vx += push * nx * giveB;
  b.vy += push * ny * giveB;
}
