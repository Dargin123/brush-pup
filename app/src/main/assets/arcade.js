'use strict';

const machine = document.querySelector('.casino-machine');
const spin = document.querySelector('.spin');
const reels = [...document.querySelectorAll('.reels span')];
const valve = document.querySelector('[data-action="valve"]');
const skateboard = document.querySelector('[data-action="skate"]');
const symbols = [
  { sign: '7', weight: 32 }, { sign: '$', weight: 29 },
  { sign: '✦', weight: 23 }, { sign: '♦', weight: 16 },
];
let skateWindow = null;
let petTime = 0;

function spinCasino() {
  if (spin.disabled || (!props.tokens && roomSave.balance < 12)) {
    if (!spin.disabled) announce('Крокодил ждёт жетон или $12');
    return;
  }
  if (props.tokens) props.tokens--;
  else roomSave.balance -= 12;

  const choices = props.ace
    ? symbols.map((symbol) => symbol.sign === '♦' ? { ...symbol, weight: 26 } : symbol)
    : symbols;
  const result = reels.map(() => chooseWeighted(choices).sign);
  const doubles = new Set(result).size === 2;
  const triple = result.every((sign) => sign === result[0]);
  const prize = triple ? ({ '7': 38, '$': 70, '✦': 51, '♦': 95 })[result[0]] : doubles ? 9 : 0;
  const keyWon = triple && result[0] === '♦';
  if (keyWon) props.caseKey = true;
  grant(prize);
  spin.disabled = true;
  machine.setAttribute('data-spinning', '');
  const motion = reduceMotion.matches ? null : setInterval(() => {
    for (const reel of reels) reel.textContent = chooseWeighted(symbols).sign;
  }, 85);
  setTimeout(() => {
    if (motion !== null) clearInterval(motion);
    result.forEach((sign, index) => { reels[index].textContent = sign; });
    machine.removeAttribute('data-spinning');
    spin.disabled = false;
    announce(keyWon ? `Три бубны: $${prize} и ключ` : prize ? `Рулетка отдала $${prize}` : 'Крокодил записал ставку себе');
    updateHud();
  }, reduceMotion.matches ? 20 : 620);
}

const actions = {
  pet() {
    if (Date.now() - petTime < 3500) return;
    petTime = Date.now();
    if (roomSave.dark) return announce('Бульдог ворчит в темноте');
    props.trust = Math.min(3, props.trust + 1);
    if (props.trust === 3 && roomSave.fed) {
      props.trust = 0;
      grant(3);
      announce('Пёс выплюнул три бакса');
    } else announce('Бульдог довольно фыркает');
  },
  valve() {
    props.valve = !props.valve;
    props.wetUntil = Date.now() + (props.valve ? 60000 : 9000);
    valve.setAttribute('aria-pressed', String(props.valve));
    announce(props.valve ? 'Труба загудела. Пол намокает.' : 'Вода стихла. Пол подсыхает.');
  },
  paper() {
    if (props.paper >= 3) return announce('Бумага уже торчит из карманов');
    props.paper++;
    announce('Рулон бумаги в кармане');
  },
  toilet() {
    const now = Date.now();
    if (!props.mealAt || now - props.mealAt < 20000) return announce('Унитаз щурится. Пока рано.');
    if (!props.paper) return announce('Унитаз смотрит на держатель бумаги');
    if (!props.valve) return announce('Ручка смыва щёлкает впустую');
    props.paper--;
    props.mealAt = 0;
    props.used++;
    announce('Унитаз протянул странный рулон');
  },
  press() {
    if (!props.used) return announce('Машинка выплюнула чистую бумагу');
    props.used--;
    const print = 25 + Math.floor(Math.random() * 21);
    grant(print);
    announce(`Рулон превратился в $${print}`);
  },
  bucket() {
    if (!props.vinyl) {
      props.vinyl = true;
      return announce('Под крышками лежала пластинка');
    }
    if (props.wetUntil > Date.now()) {
      props.wetUntil = Date.now();
      return announce('Ведро поймало остатки воды');
    }
    announce('На дне ведра позвякивает пыль');
  },
  vacuum() {
    if (!props.ace && Math.random() < .32) {
      props.ace = true;
      return announce('В мешке пылесоса оказался бубновый туз');
    }
    if (props.wetUntil > Date.now()) {
      props.wetUntil = Date.now();
      return announce('Пылесос проглотил лужу и возмущённо фыркнул');
    }
    announce('Мешок скрипит, ничего ценного');
  },
  record() {
    announce(props.vinyl ? 'Пластинка из ведра уже у тебя' : 'Пустой конверт пахнет крышками');
  },
  turntable() {
    if (!props.vinyl) return announce('Игла ходит по пустому диску');
    props.playing = !props.playing;
    announce(props.playing ? 'Игла поймала ритм для кикфлипа' : 'Игла поднялась с пластинки');
  },
  spinner() {
    const now = Date.now();
    if (now < props.spinUntil) return;
    props.spinUntil = now + 14000;
    const spinner = document.querySelector('[data-action="spinner"] img');
    if (!reduceMotion.matches) spinner.animate([{ rotate: '0deg' }, { rotate: '720deg' }], 570);
    const luck = Math.random();
    if (luck < .22) {
      props.caps++;
      announce('Из-под спиннера вылетела крышка');
    } else if (luck < .45) {
      roomSave.heatUntil = now + 25000;
      announce('От спиннера почему-то ускорилась чистка');
    } else announce('Спиннер выполнил свою единственную функцию');
  },
  skate() {
    if (props.valve || props.wetUntil > Date.now()) return announce('Колёса опять уехали в лужу');
    const now = Date.now();
    if (skateWindow && now <= skateWindow.end) {
      const success = now >= skateWindow.start;
      skateboard.removeAttribute('data-primed');
      skateWindow = null;
      if (!success) return announce('Доска щёлкнула раньше времени');
      if (!props.ace) {
        props.ace = true;
        announce('Кикфлип. Из-под плинтуса вылетел бубновый туз.');
      } else {
        grant(5);
        announce('За кикфлип кто-то бросил $5');
      }
      return;
    }
    const start = now + (props.playing ? 360 : 490);
    const end = start + (props.playing ? 1250 : 780) - (roomSave.liver < 40 ? 210 : 0);
    skateWindow = { start, end };
    setTimeout(() => {
      if (skateWindow?.start === start) skateboard.setAttribute('data-primed', '');
    }, start - now);
    setTimeout(() => {
      if (skateWindow?.start === start) {
        skateWindow = null;
        skateboard.removeAttribute('data-primed');
      }
    }, end - now);
    announce('Колёса нащупывают ритм');
  },
  sleep() {
    if (props.sleepUntil > Date.now()) return announce('Кровать пока тёплая');
    props.sleepUntil = Date.now() + 26000;
    roomSave.liver = Math.min(100, roomSave.liver + 23);
    roomSave.heatUntil = 0;
    if (!props.valve) props.wetUntil = 0;
    if (props.mealAt) props.mealAt -= 21000;
    if (roomSave.fed && Math.random() < .35) roomSave.fed = false;
    const dollars = advanceIdle(18000);
    announce(dollars ? `Во сне автощётка заработала $${dollars}` : 'Печень отдышалась. Комната пожила своей жизнью.');
  },
  croc() {
    if (props.caps < 2) return announce('Крокодил стучит двумя пальцами по крышкам');
    props.caps -= 2;
    props.tokens = Math.min(9999, props.tokens + 1);
    announce('Крокодил обменял две крышки на жетон');
  },
  case() {
    if (props.casePrize) return announce('Чемодан уже открыт');
    if (!props.caseKey) return announce('На замке выгравированы три бубны');
    props.caseKey = false;
    props.casePrize = 90 + Math.floor(Math.random() * 61);
    announce('Чемодан щёлкнул. Баксы лежат рядом.');
  },
  cash() {
    if (!props.casePrize) return;
    announce(`Из чемодана взято $${props.casePrize}`);
    grant(props.casePrize);
    props.casePrize = 0;
  },
  spin: spinCasino,
};

valve.setAttribute('aria-pressed', String(props.valve));
for (const button of document.querySelectorAll('[data-action]')) {
  const action = actions[button.dataset.action];
  if (!action) continue;
  button.addEventListener('click', () => {
    settleIdle();
    action();
    updateHud();
    saveRoom();
  });
}
