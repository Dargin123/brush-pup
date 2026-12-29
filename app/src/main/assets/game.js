'use strict';

const scene = document.querySelector('#scene');
const plaque = document.querySelector('#plaque');
const finger = document.querySelector('#finger');
const score = document.querySelector('#score');

const portrait = { width: 516, height: 410 };
const layer = { left: 123, top: 231, width: 241, height: 100 };
const swipeThreshold = 5;
const brushRadius = 13;
const brushEdge = 3;
const regrowDuration = 22000;
const areaPerPup = 175;

plaque.width = layer.width;
plaque.height = layer.height;
plaque.style.left = `${layer.left / portrait.width * 100}%`;
plaque.style.top = `${layer.top / portrait.height * 100}%`;
plaque.style.width = `${layer.width / portrait.width * 100}%`;
plaque.style.height = `${layer.height / portrait.height * 100}%`;

const context = plaque.getContext('2d');
const teethEdge = new Path2D(
  'M 135 251 Q 144 247 153 256 Q 161 251 170 262 Q 180 251 193 264 ' +
  'Q 208 249 227 266 Q 245 245 263 267 Q 274 250 288 263 ' +
  'Q 299 248 310 258 Q 319 247 330 253 Q 337 245 348 245 ' +
  'C 350 257 344 267 337 275 C 333 281 330 288 322 296 ' +
  'C 315 304 303 310 290 315 C 280 319 271 321 262 321 ' +
  'Q 252 326 243 321 Q 232 327 224 322 Q 214 326 208 320 ' +
  'Q 196 322 190 316 Q 177 317 171 309 C 158 306 150 289 144 279 ' +
  'C 138 271 134 260 135 251 Z'
);
context.save();
context.translate(-layer.left, -layer.top);
context.fill(teethEdge);
context.restore();
const mask = context.getImageData(0, 0, layer.width, layer.height).data;
const grime = context.createImageData(layer.width, layer.height);
const coverage = new Float32Array(layer.width * layer.height);
const thickness = new Float32Array(coverage.length);
const toothCells = [];
let fullCoverage = 0;

for (let index = 0; index < coverage.length; index++) {
  const pixel = index * 4;
  const edge = mask[pixel + 3] / 255;
  if (!edge) continue;

  coverage[index] = edge;
  thickness[index] = 1;
  toothCells.push(index);
  fullCoverage += edge;

  const x = index % layer.width;
  const y = Math.floor(index / layer.width);
  const grain = (x * 29 + y * 61 + x * y * 11) % 17 - 8;
  const mottling = Math.sin(x / 12 + y / 16) * 7 + Math.sin(y / 5 + x / 21) * 4;
  const tone = grain + mottling;
  grime.data[pixel] = 210 + tone;
  grime.data[pixel + 1] = 158 + tone;
  grime.data[pixel + 2] = 78 + tone;
}

let dirtyCoverage = fullCoverage;
let earned = 0;
let total = 0;
let active = null;
let regrowFrame = null;
let lastRegrow = 0;

function renderGrime() {
  for (const index of toothCells) {
    grime.data[index * 4 + 3] = 232 * coverage[index] * thickness[index];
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

function regrow(now) {
  const growth = Math.max(0, now - lastRegrow) / regrowDuration;
  if (growth > 0) {
    lastRegrow = now;
    dirtyCoverage = 0;
    for (const index of toothCells) {
      thickness[index] = Math.min(1, thickness[index] + growth);
      dirtyCoverage += thickness[index] * coverage[index];
    }
    renderGrime();
  }

  regrowFrame = dirtyCoverage < fullCoverage ? requestAnimationFrame(regrow) : null;
}

function startRegrowth() {
  thickness.fill(0);
  dirtyCoverage = 0;
  lastRegrow = performance.now() + 400;
  if (regrowFrame === null) regrowFrame = requestAnimationFrame(regrow);
}

function scrubSegment(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared || dirtyCoverage === 0) return;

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

      const erased = Math.min(before, (brushRadius - distance) / brushEdge);
      const after = before - erased;
      thickness[index] = after;
      removed += erased * coverage[index];
      // The same area awards more pups when it contains a thicker layer.
      weightedRemoval += (before * before - after * after) * coverage[index];
    }
  }

  if (!removed) return;
  dirtyCoverage -= removed;
  earned += weightedRemoval / areaPerPup;
  const nextTotal = Math.floor(earned);
  if (nextTotal !== total) {
    total = nextTotal;
    score.value = String(total);
    score.setAttribute('aria-label', `На счету ${total} pups`);
  }

  if (dirtyCoverage < fullCoverage * 0.006) startRegrowth();
  renderGrime();
}

scene.addEventListener('pointerdown', (event) => {
  if (active || event.button !== 0 || !event.isPrimary) return;
  const point = pointerPosition(event);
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
