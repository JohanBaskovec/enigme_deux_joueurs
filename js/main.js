import { h, shake } from './ui.js';
import { buildGame, normalizeCode, randomCode, codeLength, codeMinutes, LENGTHS, TIME_PER_ROOM, ROLES } from './game.js';
import { PUZZLES, PUZZLE_LIST } from './puzzles/index.js';
import { shapeSvg } from './art.js';
import { t, tr, lang, setLang, signName, LANGS } from './i18n.js';
import { RNG } from './rng.js';
import * as audio from './audio.js';

const STORE = 'echo-house:v1';
const app = document.getElementById('app');
let state = loadState(); // { code, role, room, startedAt, finishedAt }
let game = null;
// Cleanups of the screen on display, and of the screen being built (screens
// are built before they are mounted, so the two must not be mixed).
let cleanups = [];
let nextCleanups = [];
const onCleanup = (fn) => nextCleanups.push(fn);
let rerender = () => {}; // redraws the current screen (after a language change)

function loadState() {
  try {
    const st = JSON.parse(localStorage.getItem(STORE));
    return st && normalizeCode(st.code) ? st : null;
  } catch {
    return null;
  }
}

function saveState() {
  if (state) localStorage.setItem(STORE, JSON.stringify(state));
  else localStorage.removeItem(STORE);
}

function mount(...children) {
  cleanups.forEach((f) => f());
  cleanups = nextCleanups;
  nextCleanups = [];
  closeOverlay();
  const t = document.querySelector('.toast');
  if (t) t.classList.remove('show');
  app.replaceChildren(...children);
  document.body.dataset.role = (state && state.role) || '';
  window.scrollTo(0, 0);
}

// ---------- small UI helpers ----------

let toastTimer;
function toast(msg) {
  let t = document.querySelector('.toast');
  if (!t) {
    t = h('div', { class: 'toast', role: 'status' });
    document.body.append(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

let overlayEl = null;
function overlay(...content) {
  closeOverlay();
  overlayEl = h('div', { class: 'overlay' }, h('div', { class: 'modal' }, ...content));
  document.body.append(overlayEl);
  return closeOverlay;
}
function closeOverlay() {
  if (overlayEl) overlayEl.remove();
  overlayEl = null;
}

const roleName = (role) => t(ROLES[role].key);
const roleBadge = (role) => h('span', { class: `badge role-${role}` }, `${ROLES[role].icon} ${roleName(role)}`);

/** Turns "a **bold** word" into text and <strong> nodes. */
const rich = (str) => str.split('**').map((part, i) => (i % 2 ? h('strong', {}, part) : part));

function applyLang() {
  document.documentElement.lang = lang();
  document.title = t('title');
}

function langSwitch() {
  return h('div', { class: 'lang-switch', role: 'group', 'aria-label': t('language') },
    LANGS.map((l) => h('button', {
      class: l === lang() ? 'on' : '',
      'aria-pressed': l === lang() ? 'true' : 'false',
      onclick: () => {
        if (l === lang()) return;
        setLang(l);
        applyLang();
        rerender();
      },
    }, l.toUpperCase())));
}

function signTile(sign, size = 44) {
  return h('div', { class: 'sign' }, shapeSvg(sign.shape, sign.color, { size }), h('small', {}, signName(sign)));
}

let wakeLock = null;
async function keepAwake() {
  try {
    if ('wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch { /* not supported or refused: fine */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state && state.startedAt && !state.finishedAt) keepAwake();
});

// ---------- screens ----------

function home() {
  rerender = home;
  const saved = state && state.code;
  mount(h('main', { class: 'screen home' },
    langSwitch(),
    h('div', { class: 'logo' }, '🏮'),
    h('h1', {}, t('title')),
    h('p', { class: 'tagline' }, t('tagline')),
    saved && h('button', { class: 'btn primary', onclick: resume },
      state.finishedAt ? t('seeResults', state.code) : t('continue', state.code, Math.min(state.room + 1, codeLength(state.code)))),
    h('button', { class: `btn ${saved ? '' : 'primary'}`, onclick: () => createScreen() }, t('newGame')),
    h('button', { class: 'btn', onclick: joinScreen }, t('joinGame')),
    h('button', { class: 'btn ghost', onclick: () => helpScreen() }, t('howToPlay'))));
}

function resume() {
  game = buildGame(state.code);
  if (state.finishedAt) endScreen();
  else if (state.startedAt) roomScreen();
  else lobby();
}

function createScreen(lengthIdx = 1, timeIdx = 0) {
  rerender = () => createScreen(lengthIdx, timeIdx);
  const group = (options, selected, pick) => h('div', { class: 'choices' }, options.map(([title, sub], i) => h('button', {
    class: `btn choice${i === selected ? ' selected' : ''}`,
    'aria-pressed': i === selected ? 'true' : 'false',
    onclick: () => pick(i),
  }, h('strong', {}, title), h('small', {}, sub))));
  mount(h('main', { class: 'screen' },
    backBtn(home),
    h('h2', {}, t('newGame')),
    h('h3', {}, t('houseSize')),
    group(LENGTHS.map((n, i) => [`${t('sizes')[i]} · ${t('rooms', n)}`, t('durations')[i]]), lengthIdx,
      (i) => createScreen(i, timeIdx)),
    h('h3', {}, t('timeLimit')),
    group(TIME_PER_ROOM.map((perRoom, i) => [t('timeNames')[i], t('timeDesc', perRoom * LENGTHS[lengthIdx])]), timeIdx,
      (i) => createScreen(lengthIdx, i)),
    h('button', {
      class: 'btn primary',
      // The house's content language follows the creator's language.
      onclick: () => roleScreen(randomCode(lengthIdx, timeIdx, lang()), true),
    }, t('create'))));
}

function joinScreen() {
  rerender = joinScreen;
  const input = h('input', {
    class: 'code-input',
    placeholder: lang() === 'fr' ? 'LUNE-527' : 'FERN-527',
    autocomplete: 'off',
    autocapitalize: 'characters',
    spellcheck: 'false',
  });
  const form = h('form', {
    onsubmit: (e) => {
      e.preventDefault();
      const code = normalizeCode(input.value);
      if (!code) {
        shake(input);
        toast(t('badCode'));
        return;
      }
      roleScreen(code, false);
    },
  }, input, h('button', { class: 'btn primary', type: 'submit' }, t('next')));
  mount(h('main', { class: 'screen' },
    backBtn(home),
    h('h2', {}, t('joinGame')),
    h('p', {}, t('joinIntro')),
    form));
  input.focus();
}

function roleScreen(code, isCreator) {
  rerender = () => roleScreen(code, isCreator);
  const pick = (role) => {
    state = { code, role, room: 0, startedAt: null, finishedAt: null };
    saveState();
    game = buildGame(code);
    lobby();
  };
  mount(h('main', { class: 'screen' },
    backBtn(isCreator ? () => createScreen() : joinScreen),
    h('h2', {}, isCreator ? t('readCode') : t('code')),
    h('div', { class: 'big-code' }, code),
    h('p', { class: 'center small' }, `${t('rooms', codeLength(code))} · ${t('limitLabel', codeMinutes(code))}`),
    isCreator && navigator.share && h('button', {
      class: 'btn ghost',
      onclick: () => {
        const url = `${location.origin}${location.pathname}?join=${code}`;
        navigator.share({ title: t('title'), text: t('shareText', code), url }).catch(() => {});
      },
    }, t('sendLink')),
    h('h3', {}, t('pickLantern')),
    h('p', {}, t('eachDifferent')),
    h('div', { class: 'row' },
      h('button', { class: 'btn role-btn role-moon', onclick: () => pick('moon') }, h('span', { class: 'role-icon' }, '🌙'), roleName('moon')),
      h('button', { class: 'btn role-btn role-sun', onclick: () => pick('sun') }, h('span', { class: 'role-icon' }, '☀️'), roleName('sun')))));
}

function lobby() {
  rerender = lobby;
  const other = state.role === 'moon' ? 'sun' : 'moon';
  mount(h('main', { class: 'screen' },
    h('div', { class: 'top-row' }, backBtn(() => { state = null; saveState(); home(); }, t('leave')), langSwitch()),
    h('h2', {}, t('ready')),
    h('p', {}, `${t('youAre')} `, roleBadge(state.role), `${t('partnerShouldBe')} `, roleBadge(other), '.'),
    h('div', { class: 'big-code small-code' }, state.code),
    h('p', {}, t('checkSigns')),
    h('div', { class: 'signs' }, game.fingerprint.map((sg) => signTile(sg, 48))),
    h('p', { class: 'center small' }, `${t('rooms', game.length)} · ${t('limitLabel', game.minutes)}`),
    h('div', { class: 'note tips' }, h('p', {}, t('tip1')), h('p', {}, t('tip2')),
      h('p', {}, game.minutes ? t('tip3Timed', game.minutes) : t('tip3'))),
    h('button', {
      class: 'btn primary',
      onclick: () => {
        audio.unlock();
        if (!state.startedAt) state.startedAt = Date.now();
        saveState();
        roomScreen();
      },
    }, t('enter'))));
}

// ---------- time limit ----------

/** When the clock runs out (ms timestamp), or null without a limit. */
function deadline() {
  if (!game || !game.minutes || !state || !state.startedAt || state.timerOff) return null;
  return state.startedAt + game.minutes * 60000;
}

const fmtTime = (ms) => {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};

let doorShowing = false; // don't interrupt a door sign with the time-up screen

function timerChip() {
  if (!deadline()) return null;
  const el = h('div', { class: 'timer', role: 'timer', 'aria-label': t('timeLeft') });
  const tick = () => {
    const left = deadline() - Date.now();
    el.textContent = `⏳ ${fmtTime(left)}`;
    el.classList.toggle('urgent', left < 60000);
    if (left <= 0 && !doorShowing) {
      clearInterval(iv);
      timeUp();
    }
  };
  const iv = setInterval(tick, 1000);
  onCleanup(() => clearInterval(iv));
  setTimeout(tick, 0);
  return el;
}

function timeUp() {
  audio.fail();
  overlay(
    h('div', { class: 'logo' }, '🕯️'),
    h('h2', {}, t('timeUp')),
    h('p', {}, t('timeUpText')),
    h('button', {
      class: 'btn primary',
      onclick: () => {
        state.timerOff = true;
        saveState();
        roomScreen();
      },
    }, t('keepPlaying')),
    h('button', { class: 'btn ghost', onclick: () => { closeOverlay(); home(); } }, t('backToTitle')));
}

function roomScreen() {
  doorShowing = false;
  rerender = roomScreen;
  const room = game.rooms[state.room];
  if (!room) {
    endScreen();
    return;
  }
  keepAwake();
  const P = PUZZLES[room.type];
  const isSolver = room.solver === state.role;
  const [roomName, flavorText] = tr(P.flavor[room.flavor]);
  const ctx = {
    solve: () => doorOpened(room),
    toast,
    onCleanup,
  };
  const body = isSolver ? P.renderSolver(room.data, ctx) : P.renderGuide(room.data, ctx);
  const progress = h('div', { class: 'progress' },
    game.rooms.map((r, i) => h('span', { class: i < state.room ? 'done' : i === state.room ? 'now' : '' })));

  mount(h('main', { class: 'screen room' },
    h('header', { class: 'room-head' },
      h('div', {},
        h('div', { class: 'room-num' }, t('roomOf', state.room + 1, game.length)),
        h('h2', {}, roomName)),
      h('div', { class: 'head-right' },
        timerChip(),
        h('button', { class: 'icon-btn', onclick: () => menu(room, isSolver), 'aria-label': t('menu') }, '⋯'))),
    progress,
    h('p', { class: 'flavor' }, flavorText),
    h('div', { class: `role-line ${isSolver ? 'solver' : 'guide'}` },
      h('strong', {}, isSolver ? t('solverRole') : t('guideRole')),
      h('span', {}, isSolver ? P.solverHint(room.data) : P.guideHint(room.data))),
    body,
    !isSolver && h('button', { class: 'btn follow', onclick: () => confirmDoor(room) }, t('partnerOpened'))));
}

function doorOpened(room, skipped = false) {
  doorShowing = true;
  if (!skipped) audio.success();
  overlay(
    h('h2', {}, skipped ? t('sideDoor') : t('doorOpen')),
    h('p', {}, t('signGlows')),
    h('div', { class: 'big-sign' }, shapeSvg(room.door.shape, room.door.color, { size: 120 })),
    h('p', { class: 'sign-name' }, signName(room.door)),
    h('button', { class: 'btn primary', onclick: advance }, state.room + 1 >= game.length ? t('stepOutside') : t('stepThrough')));
}

function confirmDoor(room) {
  overlay(
    h('h2', {}, t('whichSign')),
    h('div', { class: 'sign-choices' }, room.doorChoices.map((sg) => {
      const b = h('button', { class: 'sign-btn' }, signTile(sg, 56));
      b.addEventListener('click', () => {
        if (sg === room.door) {
          audio.success();
          advance();
        } else {
          audio.fail();
          shake(b);
          toast(t('wrongSign'));
        }
      });
      return b;
    })),
    h('button', { class: 'btn ghost', onclick: closeOverlay }, t('notYet')));
}

function advance() {
  state.room += 1;
  if (state.room >= game.length) state.finishedAt = Date.now();
  saveState();
  if (state.finishedAt) endScreen();
  else roomScreen();
}

function menu(room, isSolver) {
  overlay(
    h('h2', {}, t('menu')),
    h('div', { class: 'menu-lang' }, h('span', {}, t('language')), langSwitch()),
    h('button', { class: 'btn', onclick: () => helpScreen(roomScreen) }, t('howToPlay')),
    h('button', {
      class: 'btn',
      onclick: () => {
        if (isSolver) doorOpened(room, true);
        else confirmDoor(room);
      },
    }, t('skipRoom')),
    h('p', { class: 'small' }, isSolver ? t('skipSolver') : t('skipGuide')),
    h('button', { class: 'btn', onclick: () => { closeOverlay(); home(); } }, t('backToTitle')),
    h('button', { class: 'btn ghost', onclick: closeOverlay }, t('close')));
}

function endScreen() {
  rerender = endScreen;
  const mins = Math.max(1, Math.round((state.finishedAt - state.startedAt) / 60000));
  mount(h('main', { class: 'screen end' },
    langSwitch(),
    h('div', { class: 'logo' }, '🌅'),
    h('h1', {}, t('madeIt')),
    h('p', { class: 'tagline' }, t('endText', game.length, mins)),
    game.minutes > 0 && h('p', { class: 'center' }, (() => {
      const spare = state.startedAt + game.minutes * 60000 - state.finishedAt;
      return state.timerOff || spare <= 0 ? t('endLate') : t('endSpare', fmtTime(spare));
    })()),
    h('p', { class: 'center' }, t('another')),
    h('button', { class: 'btn primary', onclick: () => { state = null; saveState(); createScreen(); } }, t('newGame')),
    h('button', { class: 'btn', onclick: () => { state = null; saveState(); joinScreen(); } }, t('joinGame')),
    h('button', { class: 'btn ghost', onclick: home }, t('titleScreen'))));
}

function helpScreen(back = home) {
  rerender = () => helpScreen(back);
  mount(h('main', { class: 'screen help' },
    h('div', { class: 'top-row' }, backBtn(back), langSwitch()),
    h('h2', {}, t('howToPlay')),
    h('ol', {}, t('help').map((item) => h('li', {}, rich(item)))),
    h('p', { class: 'small' }, t('helpFoot')),
    h('button', { class: 'btn primary', onclick: back }, t('gotIt'))));
}

function backBtn(fn, label = t('back')) {
  return h('button', { class: 'back', onclick: fn }, label);
}

// ---------- developer gallery: open index.html?dev ----------

function devScreen() {
  rerender = devScreen;
  const seedInput = h('input', { class: 'code-input', value: params.get('seed') || 'dev1' });
  const levelSel = h('select', {}, [0, 1, 2].map((l) => h('option', { value: l }, `Level ${l}`)));
  const typeSel = h('select', {}, PUZZLE_LIST.map((p) => h('option', { value: p.id }, p.name)));
  const out = h('div', { class: 'dev-out' });
  const render = () => {
    params.set('type', typeSel.value);
    params.set('level', levelSel.value);
    params.set('seed', seedInput.value);
    const P = PUZZLES[typeSel.value];
    const data = P.generate(new RNG(seedInput.value), Number(levelSel.value), lang());
    const ctx = { solve: () => toast(t('solved')), toast, onCleanup };
    out.replaceChildren(
      h('section', {}, h('h3', {}, t('solverRole')), h('p', { class: 'small' }, P.solverHint(data)), P.renderSolver(data, ctx)),
      h('section', {}, h('h3', {}, t('guideRole')), h('p', { class: 'small' }, P.guideHint(data)), P.renderGuide(data, ctx)),
      h('details', {}, h('summary', {}, 'Answer'), P.answerText && h('p', {}, P.answerText(data)), h('pre', {}, JSON.stringify(P.answer(data)))));
  };
  [seedInput, levelSel, typeSel].forEach((el) => el.addEventListener('change', render));
  document.body.classList.add('dev');
  if (params.get('type')) typeSel.value = params.get('type');
  if (params.get('level')) levelSel.value = params.get('level');
  render();
  mount(h('main', { class: 'screen' },
    h('div', { class: 'top-row' }, h('h2', {}, 'Puzzle gallery'), langSwitch()),
    h('div', { class: 'row' }, typeSel, levelSel, seedInput), out));
}

const params = new URLSearchParams(location.search);
if (LANGS.includes(params.get('lang'))) setLang(params.get('lang'));
applyLang();
const joinCode = normalizeCode(params.get('join'));
if (params.has('dev')) devScreen();
else if (joinCode) {
  history.replaceState(null, '', location.pathname);
  roleScreen(joinCode, false);
} else home();
