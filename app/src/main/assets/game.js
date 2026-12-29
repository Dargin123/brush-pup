'use strict';

const scene = document.querySelector('#scene');
const plaque = document.querySelector('#plaque');
const finger = document.querySelector('#finger');
const score = document.querySelector('#score');
const progress = document.querySelector('#progress');
const percent = document.querySelector('#percent');
const hint = document.querySelector('#hint');
const complete = document.querySelector('#complete');

const width = 516;
const height = 410;
const scrubPerSpot = 24;
const swipeThreshold = 5;
const brushRadius = 13;
const positions = [
  [151, 270], [172, 274], [202, 278], [238, 279], [273, 277], [303, 274],
  [178, 305], [208, 311], [240, 312], [272, 310], [302, 302], [328, 286],
];
const spots = positions.map(([x, y]) => {
  const element = document.createElement('span');
  element.className = 'spot';
  place(element, { x, y });
  element.style.width = `${26 / width * 100}%`;
  element.style.height = `${19 / height * 100}%`;
  plaque.append(element);
  return { x, y, element, scrub: 0 };
});

let active = null;
let total = 0;
let clean = 0;

function place(element, point) {
  element.style.left = `${point.x / width * 100}%`;
  element.style.top = `${point.y / height * 100}%`;
}

function position(event) {
  const rect = scene.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * width,
    y: (event.clientY - rect.top) / rect.height * height,
  };
}

function renderProgress() {
  const value = Math.floor(clean / spots.length * 100);
  score.value = String(total);
  score.setAttribute('aria-label', `На счету ${total} pups`);
  progress.value = value;
  progress.setAttribute('aria-valuetext', `${value}%`);
  percent.textContent = `${value}%`;
}

function showGain(point, amount) {
  const gain = document.createElement('span');
  gain.className = 'gain';
  gain.setAttribute('aria-hidden', 'true');
  gain.textContent = `+${amount} pups`;
  place(gain, point);
  scene.append(gain);
  setTimeout(() => gain.remove(), 650);
}

function finishRound() {
  hint.textContent = 'Зубы блестят!';
  complete.hidden = false;
  setTimeout(() => {
    for (const spot of spots) {
      spot.scrub = 0;
      spot.element.style.opacity = '1';
    }
    clean = 0;
    complete.hidden = true;
    hint.textContent = 'Проведи пальцем по зубам';
    renderProgress();
  }, 1250);
}

function scrubSegment(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (!distance || clean === spots.length) return;

  // Sample the whole path so a quick swipe still crosses each tooth.
  const steps = Math.ceil(distance / 3);
  const step = distance / steps;
  let gained = 0;
  let lastCleaned;

  for (let index = 0; index < steps; index++) {
    const fraction = (index + 0.5) / steps;
    const x = from.x + dx * fraction;
    const y = from.y + dy * fraction;
    let nearest;
    let nearestDistance = brushRadius ** 2;

    for (const spot of spots) {
      if (spot.scrub === scrubPerSpot) continue;
      const squaredDistance = (x - spot.x) ** 2 + (y - spot.y) ** 2;
      if (squaredDistance < nearestDistance) {
        nearest = spot;
        nearestDistance = squaredDistance;
      }
    }

    if (!nearest) continue;
    nearest.scrub = Math.min(scrubPerSpot, nearest.scrub + step);
    nearest.element.style.opacity = String(1 - nearest.scrub / scrubPerSpot);
    if (nearest.scrub === scrubPerSpot) {
      gained++;
      lastCleaned = nearest;
    }
  }

  if (!gained) return;
  total += gained;
  clean += gained;
  showGain(lastCleaned, gained);
  renderProgress();
  if (clean === spots.length) finishRound();
}

scene.addEventListener('pointerdown', (event) => {
  if (active || event.button !== 0 || !event.isPrimary) return;
  const point = position(event);
  active = { id: event.pointerId, point, started: false };
  scene.setPointerCapture(event.pointerId);
  place(finger, point);
  finger.hidden = false;
});

scene.addEventListener('pointermove', (event) => {
  if (event.pointerId !== active?.id) return;
  const point = position(event);
  place(finger, point);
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
