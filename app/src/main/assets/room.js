'use strict';

const walls = document.querySelector('#walls');
const ring = document.querySelector('#wall-ring');
const wallNav = document.querySelector('.wall-nav');
const sheet = document.querySelector('#sheet');
const tube = document.querySelector('#tube');

const wallScenes = {
  dog: document.querySelector('#dog-wall'),
  beer: document.querySelector('#beer-wall'),
  service: document.querySelector('#service-wall'),
  corner: document.querySelector('#corner-wall'),
  casino: document.querySelector('#casino-wall'),
};
const wallOrder = Object.keys(wallScenes);
const wallStep = 360 / wallOrder.length;
let facing = 'dog';
let turning = false;
let camera = 0;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

for (const [index, wall] of Object.values(wallScenes).entries()) {
  wall.style.setProperty('--wall-angle', `${-index * wallStep}deg`);
}

function sizePentagon() {
  const depth = walls.clientWidth / (2 * Math.tan(Math.PI / wallOrder.length));
  walls.style.setProperty('--wall-depth', `${depth}px`);
}
new ResizeObserver(sizePentagon).observe(walls);
sizePentagon();

function rotateRoom(step) {
  const index = (wallOrder.indexOf(facing) + step + wallOrder.length) % wallOrder.length;
  face(wallOrder[index], step);
}

async function face(next, direction) {
  if (next === facing || turning) return;
  turning = true;
  const offset = (wallOrder.indexOf(next) - wallOrder.indexOf(facing) + wallOrder.length) % wallOrder.length;
  const distance = direction ?? (offset <= wallOrder.length / 2 ? offset : offset - wallOrder.length);
  const from = wallScenes[facing];
  const to = wallScenes[next];
  from.inert = true;
  facing = next;
  for (const button of wallNav.querySelectorAll('button')) {
    if (button.dataset.wall === next) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  }

  const previous = camera;
  camera += distance * wallStep;
  if (!reduceMotion.matches) {
    const depth = walls.style.getPropertyValue('--wall-depth');
    const transform = (angle) => `translateZ(${depth}) rotateY(${angle}deg)`;
    walls.setAttribute('data-turning', '');
    const move = ring.animate([
      { transform: transform(previous) },
      { transform: transform(camera) },
    ], { duration: 390, easing: 'cubic-bezier(.2,.72,.28,1)', fill: 'both' });
    await move.finished.catch(() => {});
    walls.removeAttribute('data-turning');
    move.cancel();
  }
  to.inert = false;
  turning = false;
  walls.dispatchEvent(new Event('wallchange'));
}

wallNav.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-wall]');
  if (button) face(button.dataset.wall);
});

let turnSwipe = null;
let suppressWallClick = false;
const turnThreshold = () => Math.min(53, walls.clientWidth * .135);
walls.addEventListener('pointerdown', (event) => {
  if (event.defaultPrevented || turning || !event.isPrimary || event.button !== 0) return;
  suppressWallClick = false;
  turnSwipe = {
    id: event.pointerId, x: event.clientX, y: event.clientY,
    control: event.target.closest('button[data-action]'),
  };
});

window.addEventListener('pointermove', (event) => {
  if (event.pointerId !== turnSwipe?.id) return;
  const dx = event.clientX - turnSwipe.x;
  const dy = event.clientY - turnSwipe.y;
  if (!suppressWallClick && Math.abs(dx) > turnThreshold() * .75 && Math.abs(dx) > Math.abs(dy) * 1.25) {
    suppressWallClick = true;
    walls.setPointerCapture(event.pointerId);
  }
});

window.addEventListener('pointerup', (event) => {
  if (event.pointerId !== turnSwipe?.id) return;
  const dx = event.clientX - turnSwipe.x;
  const dy = event.clientY - turnSwipe.y;
  if (Math.abs(dx) > turnThreshold() && Math.abs(dx) > Math.abs(dy) * 1.25) {
    suppressWallClick = true;
    rotateRoom(dx > 0 ? 1 : -1);
  } else if (!suppressWallClick && turnSwipe.control && Math.hypot(dx, dy) < 10
      && event.target.closest('button[data-action]') === turnSwipe.control) {
    turnSwipe.control.click();
    suppressWallClick = true;
  }
  turnSwipe = null;
});

window.addEventListener('pointercancel', (event) => {
  if (event.pointerId === turnSwipe?.id) turnSwipe = null;
});

walls.addEventListener('click', (event) => {
  if (!suppressWallClick || event.detail === 0) return;
  event.preventDefault();
  event.stopPropagation();
  suppressWallClick = false;
}, { capture: true });

document.addEventListener('keydown', (event) => {
  if (sheet.open) return;
  if (event.key === 'ArrowRight') rotateRoom(1);
  if (event.key === 'ArrowLeft') rotateRoom(-1);
});

function openSheet() {
  if (!sheet.open) {
    sheet.showModal();
    sheet.querySelector('[aria-selected="true"]').focus();
  }
}

let tubeStart = null;
tube.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  tubeStart = { id: event.pointerId, y: event.clientY };
  tube.setPointerCapture(event.pointerId);
});
tube.addEventListener('pointermove', (event) => {
  if (event.pointerId !== tubeStart?.id) return;
  tube.style.setProperty('--pull', `${Math.max(-55, Math.min(0, event.clientY - tubeStart.y))}px`);
});
function releaseTube(event) {
  if (event.pointerId !== tubeStart?.id) return;
  const travel = tubeStart.y - event.clientY;
  const lifted = event.type === 'pointerup' && (travel > 32 || Math.abs(travel) < 10);
  tubeStart = null;
  tube.style.removeProperty('--pull');
  if (lifted) openSheet();
}
tube.addEventListener('pointerup', releaseTube);
tube.addEventListener('pointercancel', releaseTube);
tube.addEventListener('click', openSheet);

const sheetTop = document.querySelector('#sheet-top');
let sheetStart = null;
sheetTop.addEventListener('pointerdown', (event) => {
  if (event.target.closest('button') || !event.isPrimary) return;
  sheetStart = { id: event.pointerId, y: event.clientY };
  sheetTop.setPointerCapture(event.pointerId);
});
sheetTop.addEventListener('pointerup', (event) => {
  if (event.pointerId !== sheetStart?.id) return;
  if (event.clientY - sheetStart.y > 44) sheet.close();
  sheetStart = null;
});
sheetTop.addEventListener('pointercancel', () => { sheetStart = null; });
document.querySelector('#close-sheet').addEventListener('click', () => sheet.close());
sheet.addEventListener('close', () => tube.focus());
sheet.addEventListener('click', (event) => {
  if (event.target !== sheet) return;
  const box = sheet.getBoundingClientRect();
  if (event.clientY < box.top || event.clientX < box.left || event.clientX > box.right) sheet.close();
});

const tabs = Array.from(sheet.querySelectorAll('[role="tab"]'));
function selectTab(selected) {
  for (const tab of tabs) {
    const activeTab = tab === selected;
    tab.setAttribute('aria-selected', String(activeTab));
    tab.tabIndex = activeTab ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !activeTab;
  }
}

for (const tab of tabs) {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const other = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
    selectTab(other);
    other.focus();
  });
}
