/** The picture on top of the app: the moon, the sea and the three bubbles in it. */
import { GROUPS, leftShare, monthShare } from '../budget.js';
import { byId } from '../dom.js';
import { prefersStill } from '../motion/motion.js';
import { Bubble } from './bubbles.js';
import { Moon } from './moon.js';
import { Sea } from './sea.js';
import { World, bubbleRadii, liftFor } from './world.js';

const FLOOR_GAP = 6;
const STILL_HAND = 0.6; // Metres per second, per second. Less than this is only a hand trembling.
const LONGEST_READING = 50; // Milliseconds between two readings of the phone's sensor.
const SURFACING = { radius: 5, speed: -520 }; // How bubbles come up from the seabed when the app opens.
const SPENT_PUSH = 620;
const MONEY_IN_PUSH = -760;
const radians = (degrees) => (degrees * Math.PI) / 180;

export class Scene {
  #stage = byId('stage');
  #moon = new Moon(byId('moon'));
  #sea = new Sea(byId('sea-back'), byId('sea-front'));
  #world = null;
  #bubbles;
  #groups = null;
  #money = null;
  #monthId = null;
  #isStarted = false;
  #isOnScreen = false;
  #isPlaying = false;
  #frame = 0;
  #lastTime = 0;

  constructor({ onOpenGroup }) {
    this.#bubbles = GROUPS.map(({ id }) => new Bubble(id, onOpenGroup));
    byId('bubbles').append(...this.#bubbles.map((bubble) => bubble.element));
    new ResizeObserver(() => this.#layOut()).observe(this.#stage);
    new IntersectionObserver((entries) => {
      this.#isOnScreen = entries.at(-1).isIntersecting;
      this.#play();
    }).observe(this.#stage);
    document.addEventListener('visibilitychange', () => this.#play());
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      this.#sea.readColors();
      this.#drawOnce();
    });
    this.#followPhone();
  }

  /** Shows a month's money. A change within the same month also moves the water. */
  show(month, summary) {
    this.#money = { left: summary.left, share: monthShare(summary) };
    this.#moon.show(this.#isStarted ? this.#money : { ...this.#money, share: 1 }); // Full until the opening ends.
    const before = month.id === this.#monthId ? this.#groups : null;
    this.#monthId = month.id;
    this.#groups = summary.groups;
    summary.groups.forEach((group, i) => this.#bubbles[i].show(group));
    if (!this.#world) this.#layOut();
    else this.#updateBodies();
    if (before && !prefersStill()) this.#reactTo(before);
    this.#drawOnce();
  }

  /** Tilting pours the sea to one side, and moving the phone shakes it. Only while it is held upright. */
  #followPhone() {
    const isUpright = () => (screen.orientation?.angle ?? 0) === 0;
    addEventListener('deviceorientation', ({ beta, gamma }) => {
      if (beta === null || gamma === null || !isUpright()) return;
      const pullToRight = Math.cos(radians(beta)) * Math.sin(radians(gamma)); // Gravity's share across the screen.
      this.#world?.tilt(Math.asin(pullToRight));
    });
    addEventListener('devicemotion', ({ acceleration, interval }) => {
      const { x, y } = acceleration ?? {};
      if (!Number.isFinite(x) || !Number.isFinite(y) || !isUpright() || !this.#isPlaying) return;
      if (Math.hypot(x, y) < STILL_HAND) return;
      const seconds = Math.min(interval, LONGEST_READING) / 1000;
      this.#world?.jolt(x * seconds, y * seconds);
    });
  }

  /** Call when the opening is over. The bubbles come up from the seabed. */
  start() {
    if (this.#isStarted) return;
    this.#isStarted = true;
    if (this.#money) this.#moon.show(this.#money);
    this.#surface();
    this.#play();
  }

  #surface() {
    if (!this.#world || prefersStill()) return;
    for (const body of this.#world.bodies) {
      Object.assign(body, { radius: SURFACING.radius, y: this.#world.height - SURFACING.radius, vy: SURFACING.speed });
    }
  }

  #reactTo(before) {
    this.#groups.forEach((group, i) => {
      const change = group.left - before[i].left;
      if (change === 0) return;
      const body = this.#world.bodies[i];
      const push = change < 0 ? SPENT_PUSH : MONEY_IN_PUSH;
      body.vy += push;
      this.#world.splash(body.x, push);
    });
  }

  #measure() {
    const width = this.#stage.clientWidth;
    const height = this.#stage.clientHeight;
    const stage = this.#stage.getBoundingClientRect();
    const moon = byId('moon').getBoundingClientRect();
    const surface = height - parseFloat(getComputedStyle(this.#stage).getPropertyValue('--sea-depth'));
    return {
      width,
      height: height - FLOOR_GAP,
      surface,
      moon: { x: moon.left + moon.width / 2 - stage.left, y: moon.top + moon.height / 2 - stage.top, radius: moon.width / 2 },
    };
  }

  /** The stage has no size while another screen is open. */
  #layOut() {
    if (!this.#groups || this.#stage.clientWidth === 0) return;
    const size = this.#measure();
    this.#sea.resize({ width: size.width, height: this.#stage.clientHeight });
    if (this.#world) this.#world.resize(size);
    else this.#fill(size);
    this.#updateBodies();
    if (prefersStill()) this.#world.settle();
    this.#drawOnce();
  }

  #fill(size) {
    this.#world = new World(size);
    this.#bubbles.forEach((bubble, i) => {
      const x = (size.width * (i + 0.5)) / this.#bubbles.length;
      const body = this.#world.add({ id: bubble.id, radius: 1, lift: 1, x });
      if (!prefersStill()) bubble.makeThrowable(body, () => this.#play());
    });
    if (this.#isStarted) this.#surface();
  }

  #updateBodies() {
    if (!this.#world) return;
    const radii = bubbleRadii(this.#groups.map((group) => group.budget), this.#world.width);
    this.#world.bodies.forEach((body, i) => {
      const group = this.#groups[i];
      body.targetRadius = radii[i];
      body.lift = liftFor({ share: leftShare(group), isOver: group.left < 0 });
    });
    if (prefersStill()) this.#world.settle();
  }

  #drawOnce() {
    if (!this.#world || this.#stage.clientWidth === 0) return;
    this.#sea.draw(this.#world, performance.now() / 1000);
    this.#world.bodies.forEach((body, i) => this.#bubbles[i].place(body));
  }

  /** Runs only while the picture can be seen, to spare the battery. */
  #play() {
    cancelAnimationFrame(this.#frame);
    this.#isPlaying = this.#isStarted && this.#isOnScreen && !document.hidden && !prefersStill();
    if (!this.#isPlaying) return;
    this.#lastTime = performance.now();
    const tick = (now) => {
      this.#world?.advance(Math.max(0, now - this.#lastTime) / 1000);
      this.#lastTime = now;
      this.#drawOnce();
      this.#frame = requestAnimationFrame(tick);
    };
    this.#frame = requestAnimationFrame(tick);
  }
}
