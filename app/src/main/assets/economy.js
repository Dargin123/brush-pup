'use strict';

const score = document.querySelector('#score');
const liver = document.querySelector('#liver');
const liverNumber = document.querySelector('#liver-number');
const shelf = document.querySelector('#shelf');
const feedback = document.querySelector('#feedback');
const room = document.querySelector('.room');
const lightSwitch = document.querySelector('#light-switch');
const saveKey = 'brush-pup-room-v1';
const restockTime = 24000;
const drinkTypes = [
  { id: 'beer', name: 'Kozel', weight: 72, damage: 12, caps: 1 },
  { id: 'energy', name: 'Monster', weight: 20, damage: 0, caps: 0 },
  { id: 'herbal', name: 'Jägermeister', weight: 6, damage: 26, caps: 3 },
  { id: 'skull', name: 'Зелёный череп', weight: 2, damage: 43, caps: 5 },
];
const tools = [
  { radius: 13, power: .86 },
  { radius: 16, power: 1, name: 'Ватная палочка', cost: 45 },
  { radius: 21, power: 1.18, name: 'Зубная щётка', cost: 120 },
  { radius: 25, power: 1.42, name: 'Электрощётка', cost: 220 },
  { radius: 30, power: 1.64, name: 'Щётка на двоих', cost: 360 },
  { radius: 36, power: 1.96, name: 'Машинка для полировки', cost: 560 },
];
const idleRates = [0, .45, .85, 1.45];
const pasteMultipliers = [1, 1.25, 1.5, 1.8];

function chooseWeighted(options, random = Math.random) {
  let choice = random() * options.reduce((sum, option) => sum + option.weight, 0);
  return options.find((option) => (choice -= option.weight) < 0) ?? options.at(-1);
}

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
const openedAt = Date.now();
const stashKeys = ['paper', 'used', 'caps', 'tokens', 'trust', 'casePrize'];
const props = Object.fromEntries(stashKeys.map((key) => [key, integer(saved.props?.[key], 0, 0, 9999)]));
Object.assign(props, {
  valve: saved.props?.valve === true,
  vinyl: saved.props?.vinyl === true,
  playing: saved.props?.vinyl === true && saved.props?.playing === true,
  ace: saved.props?.ace === true,
  caseKey: saved.props?.caseKey === true,
  mealAt: integer(saved.props?.mealAt, 0, 0, openedAt),
  wetUntil: integer(saved.props?.wetUntil, 0, 0, openedAt + 65000),
  spinUntil: integer(saved.props?.spinUntil, 0, 0, openedAt + 20000),
  sleepUntil: integer(saved.props?.sleepUntil, 0, 0, openedAt + 26000),
});

const roomSave = {
  balance: integer(saved.balance, 0, 0, Number.MAX_SAFE_INTEGER),
  liver: integer(saved.liver, 100, 0, 100),
  tool: integer(saved.tool, 0, 0, tools.length - 1),
  paste: integer(saved.paste, saved.mint === true ? 1 : 0, 0, pasteMultipliers.length - 1),
  idle: integer(saved.idle, 0, 0, idleRates.length - 1),
  royal: integer(saved.royal, 0, 0, 6),
  fed: saved.fed === true,
  dark: saved.dark === true,
  heatUntil: integer(saved.heatUntil, 0, 0, openedAt + 50000),
  lastTick: integer(saved.lastTick, openedAt, 0, openedAt),
  idleFraction: Math.max(0, Math.min(.999999, Number(saved.idleFraction) || 0)),
  recovery: integer(saved.recovery, 0, 0, 11999),
  props,
  stock: Array.from({ length: 8 }, (_, index) => {
    const previous = saved.stock?.[index];
    return {
      kind: drinkTypes.some(({ id }) => id === previous?.kind) ? previous.kind : chooseWeighted(drinkTypes).id,
      readyAt: integer(previous?.readyAt ?? previous, 0, 0, openedAt + restockTime),
    };
  }),
};

function saveRoom() {
  try {
    localStorage.setItem(saveKey, JSON.stringify(roomSave));
  } catch {
    // Play can continue without persistent storage.
  }
}

let feedbackTimer;
function announce(message) {
  feedback.textContent = message;
  feedback.hidden = false;
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => { feedback.hidden = true; }, 2450);
}

function liverFactor() {
  if (roomSave.liver >= 80) return 1.2;
  if (roomSave.liver < 40) return .68;
  return 1;
}

function grant(amount) {
  roomSave.balance = Math.min(Number.MAX_SAFE_INTEGER, roomSave.balance + amount);
}

const roomEconomy = {
  get brushRadius() { return tools[roomSave.tool].radius * (roomSave.liver < 40 ? .84 : 1); },
  get brushPower() { return tools[roomSave.tool].power; },
  get rewardMultiplier() {
    const boost = roomSave.heatUntil > Date.now() ? 1.35 : 1;
    return liverFactor() * pasteMultipliers[roomSave.paste] * boost;
  },
  get grimeLimit() {
    return 1.7 + (roomSave.dark ? .65 : 0) + (roomSave.heatUntil > Date.now() ? .6 : 0);
  },
  get grimeGrowth() {
    return (roomSave.dark ? 1.4 : 1) * (roomSave.heatUntil > Date.now() ? 1.6 : 1);
  },
  deposit(amount) {
    grant(amount);
    updateHud();
    saveRoom();
  },
};

function advanceIdle(milliseconds) {
  const elapsed = Math.max(0, Math.min(milliseconds, 8 * 60 * 60 * 1000));
  const rate = idleRates[roomSave.idle] * liverFactor() * (roomSave.dark ? .75 : 1);
  const income = roomSave.idleFraction + elapsed * rate / 1000;
  const dollars = Math.floor(income);
  roomSave.idleFraction = income - dollars;
  grant(dollars);
  roomSave.recovery += elapsed;
  const points = Math.floor(roomSave.recovery / 12000);
  roomSave.recovery %= 12000;
  roomSave.liver = Math.min(100, roomSave.liver + points);
  return dollars;
}

function settleIdle(now = Date.now()) {
  const before = roomSave.liver;
  const dollars = advanceIdle(now - roomSave.lastTick);
  roomSave.lastTick = now;
  if (dollars || before !== roomSave.liver) updateHud();
  saveRoom();
  return dollars;
}

function dogPenalty(rate, cause) {
  if (roomSave.fed) {
    roomSave.fed = false;
    announce('Сытый пёс оставил баксы в покое');
    return;
  }
  const eaten = Math.min(roomSave.balance, Math.max(1, Math.floor(roomSave.balance * rate)));
  roomSave.balance -= eaten;
  announce(eaten ? `Пёс сгрыз $${eaten}` : cause);
}

const upgrades = [
  ...tools.slice(1).map((tool, index) => ({
    ...tool, description: 'Шире проход и сильнее нажим',
    owned: () => roomSave.tool > index,
    locked: () => roomSave.tool < index,
    buy: () => { roomSave.tool = index + 1; },
  })),
  ...[
    ['Автощётка', 160, 'Базовые $27 в минуту без свайпов'],
    ['Таймер автощётки', 280, 'Базовые $51 в минуту без свайпов'],
    ['Дежурный мотор', 460, 'Базовые $87 в минуту без свайпов'],
  ].map(([name, cost, description], index) => ({
    name, cost, description, owned: () => roomSave.idle > index,
    locked: () => roomSave.idle < index,
    buy: () => { roomSave.idle = index + 1; },
  })),
];
const shop = [
  ...[
    ['Мятная паста', 70, '+25% баксов за чистку'],
    ['Угольная паста', 145, '+50% баксов за чистку'],
    ['Паста с этикеткой «Премиум»', 265, '+80% баксов за чистку'],
  ].map(([name, cost, description], index) => ({
    name, cost, description, owned: () => roomSave.paste > index,
    locked: () => roomSave.paste < index,
    buy: () => { roomSave.paste = index + 1; },
  })),
  {
    name: 'Миска корма', cost: 20, description: 'Пёс прощает одну ошибку',
    owned: () => roomSave.fed, buy: () => { roomSave.fed = true; },
  },
  {
    name: 'Рассол', cost: 15, description: '+24 пункта к шкале печени',
    locked: () => roomSave.liver === 100,
    buy: () => { roomSave.liver = Math.min(100, roomSave.liver + 24); },
  },
  {
    name: 'Бутерброд', cost: 9, description: 'Настоящая работа для туалета',
    locked: () => props.mealAt > 0, buy: () => { props.mealAt = Date.now(); },
  },
  {
    name: 'Пачка жетонов', cost: 22, description: 'Три прокрута барабанов',
    buy: () => { props.tokens = Math.min(9999, props.tokens + 3); },
  },
  {
    name: 'Сладкий налёт', cost: 18, description: 'Зубы быстрее и сильнее пачкаются',
    buy: () => { roomSave.heatUntil = Date.now() + 45000; },
  },
];

const royal = [
  ['Трон', 180, 'Красный бархат и золотая спинка'],
  ['Корона', 320, 'Корона для самой широкой улыбки'],
  ['Золотая россыпь', 540, 'Монеты у лап бульдога'],
  ['Перстни', 830, 'Золото на передних лапах'],
  ['Браслеты', 1250, 'Толстые золотые цепи на запястьях'],
  ['Мантия', 1850, 'Бархатный плащ с золотой вышивкой и рубиновой застёжкой'],
].map(([name, cost, description], index) => ({
  name, cost, description, owned: () => roomSave.royal > index,
  locked: () => roomSave.royal < index,
  buy: () => {
    roomSave.royal = index + 1;
    announce(`Бульдог получил уровень роскоши ${roomSave.royal}`);
  },
}));
const regalia = [...document.querySelectorAll('[data-regal]')];

for (const [section, list] of [['upgrades', upgrades], ['shop', shop], ['royal', royal]]) {
  for (const product of list) {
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
    button.addEventListener('click', () => {
      settleIdle();
      if (product.owned?.() || product.locked?.() || roomSave.balance < product.cost) return;
      roomSave.balance -= product.cost;
      product.buy();
      saveRoom();
      updateHud();
    });
    row.append(copy, button);
    document.getElementById(section).append(row);
    product.button = button;
  }
}

function updateHud() {
  score.value = roomSave.balance.toLocaleString('ru-RU');
  score.setAttribute('aria-label', `На счету ${roomSave.balance} баксов`);
  liver.setAttribute('aria-valuenow', roomSave.liver);
  liverNumber.textContent = `${roomSave.liver}%`;
  liver.dataset.condition = roomSave.liver === 0 ? 'empty'
    : roomSave.liver < 40 ? 'poor' : roomSave.liver < 80 ? 'strained' : 'good';
  room.toggleAttribute('data-dark', roomSave.dark);
  lightSwitch.setAttribute('aria-pressed', String(!roomSave.dark));
  document.querySelector('#spin-price').textContent = props.tokens ? `${props.tokens} жет.` : '$12';
  document.querySelector('#cash-prop').hidden = !props.casePrize;

  for (const part of regalia) part.hidden = Number(part.dataset.regal) > roomSave.royal;
  for (const product of [...upgrades, ...shop, ...royal]) {
    const owned = product.owned?.();
    product.button.textContent = owned ? 'Есть' : `$${product.cost}`;
    product.button.setAttribute('aria-label', `${product.name}, ${owned ? 'уже есть' : `$${product.cost}`}`);
    product.button.disabled = owned || product.locked?.() || roomSave.balance < product.cost;
  }
}

const bottleButtons = roomSave.stock.map((_, index) => {
  if (index % 4 === 0) {
    const row = document.createElement('div');
    row.className = 'shelf-row';
    shelf.append(row);
  }
  const button = document.createElement('button');
  const image = document.createElement('img');
  button.type = 'button';
  button.className = 'bottle';
  button.dataset.action = 'drink';
  button.dataset.bottle = index;
  image.alt = '';
  image.draggable = false;
  button.append(image);
  button.addEventListener('click', () => drink(index));
  shelf.lastElementChild.append(button);
  return button;
});

let restockTimer;
function updateStock() {
  clearTimeout(restockTimer);
  const now = Date.now();
  let next = Infinity;
  let changed = false;
  bottleButtons.forEach((button, index) => {
    const slot = roomSave.stock[index];
    if (slot.readyAt && slot.readyAt <= now) {
      slot.kind = chooseWeighted(drinkTypes).id;
      slot.readyAt = 0;
      changed = true;
    }
    const drink = drinkTypes.find((type) => type.id === slot.kind);
    button.disabled = slot.readyAt > now;
    button.setAttribute('aria-label', `Выпить ${drink.name}, место ${index + 1}`);
    if (button.dataset.kind !== slot.kind) {
      button.dataset.kind = slot.kind;
      button.firstElementChild.src = `props/${drink.id}.png`;
    }
    if (button.disabled) next = Math.min(next, slot.readyAt);
  });
  if (changed) saveRoom();
  if (next !== Infinity) restockTimer = setTimeout(updateStock, next - now + 30);
}

function drink(index) {
  const now = Date.now();
  const slot = roomSave.stock[index];
  if (slot.readyAt > now) return;
  const type = drinkTypes.find((candidate) => candidate.id === slot.kind);
  settleIdle(now);
  slot.readyAt = now + restockTime;
  roomSave.liver = Math.max(0, roomSave.liver - type.damage);
  props.caps = Math.min(9999, props.caps + type.caps);
  if (type.id === 'energy') {
    roomSave.heatUntil = now + 45000;
    announce('Энергос разогнал чистку. Налёт тоже.');
  } else if (roomSave.liver <= 40) {
    dogPenalty(.1, 'Рука стала менее точной');
  } else {
    announce(`${type.name} · крышки +${type.caps}`);
  }
  updateStock();
  updateHud();
  saveRoom();
}

lightSwitch.addEventListener('click', () => {
  settleIdle();
  roomSave.dark = !roomSave.dark;
  announce(roomSave.dark ? 'В темноте бульдог рычит' : 'Бульдог затих');
  updateHud();
  saveRoom();
});
liver.tabIndex = 0;
liver.addEventListener('click', () => {
  announce(roomSave.liver >= 80 ? 'Бодрая печень: +20% к заработку'
    : roomSave.liver < 40 ? 'Печень устала: уже мазки и меньше баксов' : 'Печень восстанавливается');
});
liver.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    liver.click();
  }
});

updateHud();
updateStock();
const away = openedAt - roomSave.lastTick;
const offlineBucks = settleIdle();
if (away > 8000 && offlineBucks > 0) announce(`Автощётка заработала $${offlineBucks}`);
setInterval(settleIdle, 1000);
document.addEventListener('visibilitychange', () => {
  settleIdle();
  updateStock();
});
