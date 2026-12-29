'use strict';

const scene = document.querySelector('#scene');
const plaque = document.querySelector('#plaque');
const finger = document.querySelector('#finger');
const portrait = { width: 516, height: 1118 };
const layer = { left: 127, top: 448, width: 251, height: 108 };
const swipeThreshold = 5;
const brushEdge = 3;
const grimeTime = 11500;
const startingLayer = 1.2;
const areaPerBuck = 245;

plaque.width = layer.width;
plaque.height = layer.height;
plaque.style.left = `${layer.left / portrait.width * 100}%`;
plaque.style.top = `${layer.top / portrait.height * 100}%`;
plaque.style.width = `${layer.width / portrait.width * 100}%`;
plaque.style.height = `${layer.height / portrait.height * 100}%`;

const context = plaque.getContext('2d');
const teethEdge = new Path2D(
  'M 138 464 Q 146 462 154 472 Q 161 467 174 480 Q 185 468 199 482 ' +
  'Q 217 461 234 482 Q 252 461 269 482 Q 284 464 298 479 ' +
  'Q 309 465 323 475 Q 334 464 344 469 Q 353 460 365 459 ' +
  'C 365 476 359 489 349 496 C 346 507 340 514 331 519 ' +
  'Q 325 529 312 529 Q 306 537 294 535 Q 284 542 274 538 ' +
  'Q 264 544 253 539 Q 244 545 233 540 Q 224 544 215 539 ' +
  'Q 204 542 196 536 Q 187 539 179 531 Q 166 532 162 521 ' +
  'C 153 516 154 505 148 499 C 142 493 138 476 138 464 Z'
);
context.save();
context.translate(-layer.left, -layer.top);
context.fill(teethEdge);
context.restore();
const mask = context.getImageData(0, 0, layer.width, layer.height).data;
const grime = context.createImageData(layer.width, layer.height);
const coverage = new Float32Array(layer.width * layer.height);
const thickness = new Float32Array(coverage.length);
const texture = new Float32Array(coverage.length);
const toothCells = [];
let fullCoverage = 0;

for (let index = 0; index < coverage.length; index++) {
  const pixel = index * 4;
  const edge = mask[pixel + 3] / 255;
  if (!edge) continue;

  coverage[index] = edge;
  thickness[index] = startingLayer;
  toothCells.push(index);
  fullCoverage += edge;

  const x = index % layer.width;
  const y = Math.floor(index / layer.width);
  const grain = (x * 29 + y * 61 + x * y * 11) % 17 - 8;
  const mottling = Math.sin(x / 12 + y / 16) * 7 + Math.sin(y / 5 + x / 21) * 4;
  texture[index] = grain + mottling;
}

let dirtyCoverage = fullCoverage * startingLayer;
let pendingBucks = 0;
let active = null;
let lastRegrow = performance.now();

function renderGrime() {
  for (const index of toothCells) {
    const pixel = index * 4;
    const amount = thickness[index];
    const dark = Math.max(0, amount - 1) * 28;
    const tone = texture[index];
    grime.data[pixel] = 214 + tone - dark;
    grime.data[pixel + 1] = 166 + tone - dark;
    grime.data[pixel + 2] = 86 + tone - dark * .8;
    grime.data[pixel + 3] = Math.min(244, 208 * amount) * coverage[index];
  }
  context.putImageData(grime, 0, 0);
}

function pointerPosition(event) {
  const rect = scene.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * portrait.width,
    y: (event.clientY - rect.top) / rect.height * portrait.height,
  };
}

function moveFinger(point) {
  finger.style.left = `${point.x / portrait.width * 100}%`;
  finger.style.top = `${point.y / portrait.height * 100}%`;
}

function regrow() {
  const now = performance.now();
  const growth = Math.max(0, now - lastRegrow) * roomEconomy.grimeGrowth / grimeTime;
  if (!growth) return;
  lastRegrow = now;
  const limit = roomEconomy.grimeLimit;
  let added = 0;
  for (const index of toothCells) {
    const previous = thickness[index];
    if (previous >= limit) continue;
    thickness[index] = Math.min(limit, previous + growth);
    added += (thickness[index] - previous) * coverage[index];
  }
  dirtyCoverage += added;
  if (added && facing === 'dog') renderGrime();
}

function startRegrowth() {
  thickness.fill(0);
  dirtyCoverage = 0;
  lastRegrow = performance.now() + 650;
}

function scrubSegment(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared || dirtyCoverage === 0) return;
  const brushRadius = roomEconomy.brushRadius;
  const brushPower = roomEconomy.brushPower;

  const left = Math.max(0, Math.floor(Math.min(from.x, to.x) - brushRadius - layer.left));
  const right = Math.min(layer.width, Math.ceil(Math.max(from.x, to.x) + brushRadius - layer.left));
  const top = Math.max(0, Math.floor(Math.min(from.y, to.y) - brushRadius - layer.top));
  const bottom = Math.min(layer.height, Math.ceil(Math.max(from.y, to.y) + brushRadius - layer.top));
  let removed = 0;
  let weightedRemoval = 0;

  // Use a continuous capsule so fast movements erase the whole path between events.
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const index = y * layer.width + x;
      const before = thickness[index];
      if (!before) continue;

      const relativeX = x + layer.left + 0.5 - from.x;
      const relativeY = y + layer.top + 0.5 - from.y;
      const along = Math.max(0, Math.min(1, (relativeX * dx + relativeY * dy) / lengthSquared));
      const distance = Math.hypot(relativeX - along * dx, relativeY - along * dy);
      if (distance >= brushRadius) continue;

      const erased = Math.min(before, Math.min(1, (brushRadius - distance) / brushEdge) * brushPower);
      const after = before - erased;
      thickness[index] = after;
      removed += erased * coverage[index];
      // The same area pays more when it contains a thicker layer.
      weightedRemoval += (before * before - after * after) * coverage[index];
    }
  }

  if (!removed) return;
  dirtyCoverage -= removed;
  pendingBucks += weightedRemoval * roomEconomy.rewardMultiplier / areaPerBuck;
  const wholeBucks = Math.floor(pendingBucks);
  if (wholeBucks > 0) {
    pendingBucks -= wholeBucks;
    roomEconomy.deposit(wholeBucks);
  }

  if (dirtyCoverage < fullCoverage * 0.006) startRegrowth();
  renderGrime();
}

scene.addEventListener('pointerdown', (event) => {
  if (active || turning || facing !== 'dog' || event.button !== 0 || !event.isPrimary) return;
  const point = pointerPosition(event);
  const reach = 14;
  if (point.x < layer.left - reach || point.x > layer.left + layer.width + reach
      || point.y < layer.top - reach || point.y > layer.top + layer.height + reach) return;
  // A swipe starting at the mouth belongs to brushing, even if it leaves the dog.
  event.preventDefault();
  active = { id: event.pointerId, point, started: false };
  scene.setPointerCapture(event.pointerId);
  moveFinger(point);
  finger.hidden = false;
});

scene.addEventListener('pointermove', (event) => {
  if (event.pointerId !== active?.id) return;
  const point = pointerPosition(event);
  moveFinger(point);
  if (!active.started && Math.hypot(point.x - active.point.x, point.y - active.point.y) < swipeThreshold) return;

  scrubSegment(active.point, point);
  active.point = point;
  active.started = true;
});

function endSwipe(event) {
  if (event.pointerId !== active?.id) return;
  active = null;
  finger.hidden = true;
}

scene.addEventListener('pointerup', endSwipe);
scene.addEventListener('pointercancel', endSwipe);
scene.addEventListener('lostpointercapture', endSwipe);

renderGrime();
setInterval(regrow, 135);
walls.addEventListener('wallchange', () => { if (facing === 'dog') renderGrime(); });
