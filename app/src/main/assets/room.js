'use strict';

const score = document.querySelector('#score');
const liver = document.querySelector('#liver');
const liverNumber = document.querySelector('#liver-number');
const shelf = document.querySelector('#shelf');
const walls = document.querySelector('#walls');
const wallNav = document.querySelector('.wall-nav');
const feedback = document.querySelector('#feedback');
const sheet = document.querySelector('#sheet');
const tube = document.querySelector('#tube');

const saveKey = 'brush-pup-room-v1';
const bottleCount = 8;
const restockTime = 24000;
const tools = [
  { radius: 13 },
  { radius: 18, name: 'Ватная палочка', cost: 45 },
  { radius: 24, name: 'Зубная щётка', cost: 120 },
];

function readSave() {
  try {
    return JSON.parse(localStorage.getItem(saveKey)) ?? {};
  } catch {
    return {};
  }
}

function integer(value, fallback, min, max) {
  return Number.isSafeInteger(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

const saved = readSave();
const roomSave = {
  balance: integer(saved.balance, 0, 0, Number.MAX_SAFE_INTEGER),
  liver: integer(saved.liver, 100, 0, 100),
  tool: integer(saved.tool, 0, 0, tools.length - 1),
  mint: saved.mint === true,
  fed: saved.fed === true,
  stock: Array.from({ length: bottleCount }, (_, index) =>
    integer(saved.stock?.[index], 0, 0, Date.now() + restockTime)),
};

function saveRoom() {
  try {
    localStorage.setItem(saveKey, JSON.stringify(roomSave));
  } catch {
    // The room can still be played when local storage is unavailable.
  }
}

const roomEconomy = {
  get brushRadius() { return tools[roomSave.tool].radius; },
  get rewardMultiplier() { return roomSave.mint ? 1.25 : 1; },
  deposit(amount) {
    roomSave.balance = Math.min(Number.MAX_SAFE_INTEGER, roomSave.balance + amount);
    updateHud();
    saveRoom();
  },
};

const products = [
  ...tools.slice(1).map((tool, index) => {
    const level = index + 1;
    return {
      ...tool,
      section: 'upgrades',
      description: 'Стирает налёт более широкой полосой',
      owned: () => roomSave.tool >= level,
      locked: () => roomSave.tool < level - 1,
      buy: () => { roomSave.tool = level; },
    };
  }),
  {
    section: 'shop', name: 'Мятная паста', cost: 70, description: '+25% баксов за чистку',
    owned: () => roomSave.mint,
    buy: () => { roomSave.mint = true; },
  },
  {
    section: 'shop', name: 'Миска корма', cost: 20,
    description: 'Сытый пёс один раз пощадит твои баксы',
    owned: () => roomSave.fed,
    buy: () => { roomSave.fed = true; },
  },
  {
    section: 'shop', name: 'Рассол', cost: 15, description: '+24 пункта к шкале печени',
    locked: () => roomSave.liver === 100,
    buy: () => { roomSave.liver = Math.min(100, roomSave.liver + 24); },
  },
];

let feedbackTimer;

function announce(message) {
  feedback.textContent = message;
  feedback.hidden = false;
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => { feedback.hidden = true; }, 2450);
}

function purchase(product) {
  if (product.owned?.() || product.locked?.() || roomSave.balance < product.cost) return;
  roomSave.balance -= product.cost;
  product.buy();
  saveRoom();
  updateHud();
}

for (const product of products) {
  const row = document.createElement('article');
  row.className = 'product';
  const copy = document.createElement('div');
  const title = document.createElement('strong');
  const detail = document.createElement('small');
  const button = document.createElement('button');
  title.textContent = product.name;
  detail.textContent = product.description;
  copy.append(title, detail);
  button.type = 'button';
  button.addEventListener('click', () => purchase(product));
  row.append(copy, button);
  document.getElementById(product.section).append(row);
  product.button = button;
}

function updateHud() {
  score.value = roomSave.balance.toLocaleString('ru-RU');
  score.setAttribute('aria-label', `На счету ${roomSave.balance} баксов`);
  liver.setAttribute('aria-valuenow', roomSave.liver);
  liverNumber.textContent = `${roomSave.liver}%`;
  liver.dataset.condition = roomSave.liver === 0 ? 'empty'
    : roomSave.liver < 42 ? 'poor' : roomSave.liver < 76 ? 'strained' : 'good';

  for (const product of products) {
    const owned = product.owned?.();
    const locked = product.locked?.();
    product.button.textContent = owned ? 'Есть' : `$${product.cost}`;
    product.button.setAttribute('aria-label', `${product.name}, ${owned ? 'уже есть' : `$${product.cost}`}`);
    product.button.disabled = owned || locked || roomSave.balance < product.cost;
  }
}

const bottleButtons = [];
for (let index = 0; index < bottleCount; index++) {
  if (index % 4 === 0) {
    const row = document.createElement('div');
    row.className = 'shelf-row';
    shelf.append(row);
  }
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bottle';
  button.dataset.bottle = index;
  button.setAttribute('aria-label', `Выпить пиво, бутылка ${index + 1}`);
  // The bottle is drawn in CSS so each physical slot is also its own tap target.
  button.innerHTML = '<span class="bottle-glass" aria-hidden="true"><span class="bottle-label">ПИВО</span></span>';
  button.addEventListener('click', () => drink(index));
  shelf.lastElementChild.append(button);
  bottleButtons.push(button);
}

let restockTimer;
function updateStock() {
  clearTimeout(restockTimer);
  const now = Date.now();
  let next = Infinity;
  bottleButtons.forEach((button, index) => {
    const refill = roomSave.stock[index];
    button.disabled = refill > now;
    if (button.disabled) next = Math.min(next, refill);
  });
  if (next !== Infinity) restockTimer = setTimeout(updateStock, next - now + 30);
}

function drink(index) {
  const now = Date.now();
  if (roomSave.stock[index] > now) return;
  roomSave.stock[index] = now + restockTime;
  roomSave.liver = Math.max(0, roomSave.liver - 18);

  if (roomSave.liver <= 40 && roomSave.balance > 0) {
    if (roomSave.fed) {
      roomSave.fed = false;
      announce('Сытый пёс оставил баксы в покое');
    } else {
      const eaten = Math.max(1, Math.floor(roomSave.balance * 0.1));
      roomSave.balance -= eaten;
      announce(`Голодный пёс сгрыз $${eaten}`);
    }
  }
  updateStock();
  updateHud();
  saveRoom();
}

const wallScenes = {
  dog: document.querySelector('#dog-wall'),
  beer: document.querySelector('#beer-wall'),
  service: document.querySelector('#service-wall'),
  corner: document.querySelector('#corner-wall'),
};
const wallOrder = Object.keys(wallScenes);
let facing = 'dog';
let turning = false;

function rotateRoom(step) {
  const index = (wallOrder.indexOf(facing) + step + wallOrder.length) % wallOrder.length;
  face(wallOrder[index], step);
}

async function face(next, direction) {
  if (next === facing || turning) return;
  turning = true;
  const offset = (wallOrder.indexOf(next) - wallOrder.indexOf(facing) + wallOrder.length) % wallOrder.length;
  const outward = direction ?? (offset <= wallOrder.length / 2 ? 1 : -1);
  const from = wallScenes[facing];
  const to = wallScenes[next];
  from.inert = true;
  to.hidden = false;
  facing = next;
  for (const button of wallNav.querySelectorAll('button')) {
    if (button.dataset.wall === next) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  }

  try {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const timing = { duration: 390, easing: 'cubic-bezier(.2,.72,.28,1)', fill: 'both' };
      const headOn = 'translateX(0) rotateY(0deg)';
      const outgoing = from.animate([
        { transform: headOn, opacity: 1 },
        { transform: `translateX(${outward * 88}%) rotateY(${outward * -32}deg)`, opacity: .65 },
      ], timing);
      const incoming = to.animate([
        { transform: `translateX(${outward * -92}%) rotateY(${outward * 37}deg)`, opacity: .65 },
        { transform: headOn, opacity: 1 },
      ], timing);
      await Promise.allSettled([outgoing.finished, incoming.finished]);
      from.hidden = true;
      outgoing.cancel();
      incoming.cancel();
    }
  } finally {
    from.hidden = true;
    to.inert = false;
    turning = false;
  }
}

wallNav.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-wall]');
  if (button) face(button.dataset.wall);
});

let turnSwipe = null;
let suppressWallClick = false;
walls.addEventListener('pointerdown', (event) => {
  if (event.defaultPrevented || turning || !event.isPrimary || event.button !== 0) return;
  suppressWallClick = false;
  turnSwipe = {
    id: event.pointerId, x: event.clientX, y: event.clientY,
    bottle: event.target.closest('button[data-bottle]'),
  };
});

window.addEventListener('pointermove', (event) => {
  if (event.pointerId !== turnSwipe?.id) return;
  const dx = event.clientX - turnSwipe.x;
  const dy = event.clientY - turnSwipe.y;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.35) {
    suppressWallClick = true;
    walls.setPointerCapture(event.pointerId);
  }
});

window.addEventListener('pointerup', (event) => {
  if (event.pointerId !== turnSwipe?.id) return;
  const dx = event.clientX - turnSwipe.x;
  const dy = event.clientY - turnSwipe.y;
  if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.35) {
    suppressWallClick = true;
    rotateRoom(dx > 0 ? 1 : -1);
  } else if (turnSwipe.bottle && Math.hypot(dx, dy) < 10
      && event.target.closest('button[data-bottle]') === turnSwipe.bottle) {
    drink(Number(turnSwipe.bottle.dataset.bottle));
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
    const other = tabs.find((candidate) => candidate !== tab);
    selectTab(other);
    other.focus();
  });
}

updateHud();
updateStock();
