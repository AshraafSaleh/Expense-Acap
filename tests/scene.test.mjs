import assert from 'node:assert/strict';
import test from 'node:test';
import { litOutline } from '../js/scene/moon-shape.js';
import { World, bubbleRadii, liftFor } from '../js/scene/world.js';

const SIZE = { width: 390, height: 470, surface: 310, moon: { x: 195, y: 132, radius: 126 } };

function worldWith(lifts) {
  const world = new World({ ...SIZE, random: () => 0.5 });
  const radii = bubbleRadii([86_000, 52_000, 34_000], SIZE.width);
  lifts.forEach((lift, i) => world.add({ id: String(i), radius: radii[i], lift, x: 65 + i * 130 }));
  return world;
}

const full = liftFor({ share: 1, isOver: false });
const empty = liftFor({ share: 0, isOver: false });
const over = liftFor({ share: 0, isOver: true });

test('a full bubble floats higher than an empty one, and an overspent one sinks', () => {
  const world = worldWith([full, empty, over]);
  world.settle();
  const [a, b, c] = world.bodies.map(({ y, radius }) => (y + radius - SIZE.surface) / (2 * radius));
  assert.ok(a < b && b < 1, `${a} ${b}`);
  assert.ok(c > 1);
  assert.ok(Math.abs(world.bodies[2].y + world.bodies[2].radius - SIZE.height) < 2);
});

test('thrown bubbles stay on the screen, come to rest and do not overlap', () => {
  const world = worldWith([full, full, full]);
  world.tilt(0.4);
  world.bodies.forEach((body, i) => Object.assign(body, { vx: 9000 * (i - 1), vy: -9000 }));
  for (let i = 0; i < 300; i += 1) {
    world.advance(1 / 60);
    for (const { x, y, radius } of world.bodies) {
      assert.ok(Number.isFinite(x + y) && x >= radius - 1 && x <= SIZE.width - radius + 1 && y >= radius - 1);
    }
  }
  assert.ok(world.bodies.every(({ y }) => y > SIZE.surface - 40), 'every bubble is back in the water');
  world.tilt(0);
  world.settle();
  const [a, b, c] = world.bodies;
  for (const [p, q] of [[a, b], [b, c], [a, c]]) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > p.radius + q.radius - 3);
  assert.ok(world.bodies.every(({ vx, vy }) => Math.hypot(vx, vy) < 20));
});

test('a dragged bubble follows the finger and pushes the others aside smoothly', () => {
  const world = worldWith([full, full, full]);
  world.settle();
  const [held, next] = world.bodies;
  const from = { x: held.x, y: held.y };
  let speedBefore = 0;
  let xBefore = next.x;
  for (let frame = 1; frame <= 60; frame += 1) {
    const place = { x: from.x + frame * 2, y: from.y };
    world.hold(held, place);
    world.advance(1 / 60);
    assert.ok(Math.abs(held.x - place.x) < 2.1, `behind the finger by ${place.x - held.x}`);
    assert.ok(Math.hypot(held.x - next.x, held.y - next.y) > held.radius + next.radius - 2, 'no visible overlap');
    const speed = next.x - xBefore;
    assert.ok(Math.abs(speed - speedBefore) < 3, `a jump of ${speed - speedBefore} at frame ${frame}`);
    [speedBefore, xBefore] = [speed, next.x];
  }
});

test('a small tilt carries a bubble across the screen within a second, and a level hand moves nothing', () => {
  const across = (angle) => {
    const world = worldWith([full, full, full]);
    world.settle();
    const [body] = world.bodies.splice(2, 1);
    world.bodies = [body];
    body.x = body.radius;
    body.vx = 0;
    world.tilt(angle);
    for (let i = 0; i < 60; i += 1) world.advance(1 / 60);
    return body.x - body.radius;
  };
  assert.ok(across(0.25) > 200, String(across(0.25)));
  assert.ok(Math.abs(across(0.03)) < 1);
});

test('moving the phone leaves the bubbles behind, but not one that is held', () => {
  const world = worldWith([full, full, full]);
  world.hold(world.bodies[1], { x: 195, y: SIZE.surface });
  world.jolt(0.5, 0);
  assert.ok(world.bodies[0].vx < -200);
  assert.equal(world.bodies[1].vx, 0);
});

test('bubbles fit side by side on a small phone, also with no budget at all', () => {
  for (const width of [320, 390, 700]) {
    for (const budgets of [[86_000, 52_000, 34_000], [100_000, 0, 0], [0, 0, 0], [-500, 100, 100]]) {
      const radii = bubbleRadii(budgets, width);
      assert.ok(radii.every((radius) => radius >= 43 && radius <= 74));
      assert.ok(radii.reduce((sum, radius) => sum + 2 * radius, 0) <= width);
    }
  }
});

test('the lit area of the moon is the share that is left', () => {
  const litArea = (share) => {
    const [, edge, bulge] = /A([\d.]+) 96 0 0 ([01]) 100 4Z$/.exec(litOutline(share));
    return 0.5 + (bulge === '0' ? 1 : -1) * (Number(edge) / 96) * 0.5;
  };
  for (const share of [0, 0.1, 0.5, 0.937, 1]) assert.ok(Math.abs(litArea(share) - share) < 0.001);
  assert.equal(litOutline(-3), litOutline(0));
});
