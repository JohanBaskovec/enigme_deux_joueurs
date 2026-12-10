import { h, shake } from './ui.js';
import { buildGame, normalizeCode, randomCode, codeLength, LENGTHS, ROLES } from './game.js';
import { PUZZLES, PUZZLE_LIST } from './puzzles/index.js';
import { shapeSvg, signName } from './art.js';
import { RNG } from './rng.js';
import * as audio from './audio.js';

const STORE = 'echo-house:v1';
const app = document.getElementById('app');
let state = loadState(); // { code, role, room, startedAt, finishedAt }
let game = null;
let cleanups = [];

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
  cleanups = [];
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

const roleBadge = (role) => h('span', { class: `badge role-${role}` }, `${ROLES[role].icon} ${ROLES[role].name}`);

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
  const saved = state && state.code;
  mount(h('main', { class: 'screen home' },
    h('div', { class: 'logo' }, '🏮'),
    h('h1', {}, 'Echo House'),
    h('p', { class: 'tagline' }, 'A cozy puzzle house for two. Two phones, two halves of every clue, one conversation.'),
    saved && h('button', { class: 'btn primary', onclick: resume },
      state.finishedAt ? `See results for ${state.code}` : `Continue ${state.code} · room ${Math.min(state.room + 1, codeLength(state.code))}`),
    h('button', { class: `btn ${saved ? '' : 'primary'}`, onclick: createScreen }, 'New game'),
    h('button', { class: 'btn', onclick: joinScreen }, 'Join a game'),
    h('button', { class: 'btn ghost', onclick: helpScreen }, 'How to play')));
}

function resume() {
  game = buildGame(state.code);
  if (state.finishedAt) endScreen();
  else if (state.startedAt) roomScreen();
  else lobby();
}

function createScreen() {
  const opts = [
    ['Short', 'about 15 minutes'],
    ['Medium', 'about 30 minutes'],
    ['Long', 'about 50 minutes'],
  ];
  mount(h('main', { class: 'screen' },
    backBtn(home),
    h('h2', {}, 'New game'),
    h('p', {}, 'How big should the house be?'),
    opts.map(([name, time], i) => h('button', {
      class: 'btn choice',
      onclick: () => roleScreen(randomCode(i), true),
    }, h('strong', {}, `${name} · ${LENGTHS[i]} rooms`), h('small', {}, time)))));
}

function joinScreen() {
  const input = h('input', {
    class: 'code-input', placeholder: 'FERN-527', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
  });
  const form = h('form', {
    onsubmit: (e) => {
      e.preventDefault();
      const code = normalizeCode(input.value);
      if (!code) {
        shake(input);
        toast('That code doesn\'t look right: a word and 3 digits, like FERN-527.');
        return;
      }
      roleScreen(code, false);
    },
  }, input, h('button', { class: 'btn primary', type: 'submit' }, 'Next'));
  mount(h('main', { class: 'screen' },
    backBtn(home),
    h('h2', {}, 'Join a game'),
    h('p', {}, 'Type the code your partner reads to you.'),
    form));
  input.focus();
}

function roleScreen(code, isCreator) {
  const pick = (role) => {
    state = { code, role, room: 0, startedAt: null, finishedAt: null };
    saveState();
    game = buildGame(code);
    lobby();
  };
  mount(h('main', { class: 'screen' },
    backBtn(isCreator ? createScreen : joinScreen),
    h('h2', {}, isCreator ? 'Read this code to your partner' : 'Code'),
    h('div', { class: 'big-code' }, code),
    h('p', { class: 'center small' }, `${codeLength(code)} rooms`),
    isCreator && navigator.share && h('button', {
      class: 'btn ghost',
      onclick: () => {
        const url = `${location.origin}${location.pathname}?join=${code}`;
        navigator.share({ title: 'Echo House', text: `Join me in Echo House! Code: ${code}`, url }).catch(() => {});
      },
    }, 'Send the code as a link'),
    h('h3', {}, 'Pick your lantern'),
    h('p', {}, 'Each of you takes a different one.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn role-btn role-moon', onclick: () => pick('moon') }, h('span', { class: 'role-icon' }, '🌙'), 'Moon'),
      h('button', { class: 'btn role-btn role-sun', onclick: () => pick('sun') }, h('span', { class: 'role-icon' }, '☀️'), 'Sun'))));
}

function lobby() {
  const other = state.role === 'moon' ? 'sun' : 'moon';
  mount(h('main', { class: 'screen' },
    backBtn(() => { state = null; saveState(); home(); }, 'Leave'),
    h('h2', {}, 'Ready?'),
    h('p', {}, 'You are ', roleBadge(state.role), '. Your partner should be ', roleBadge(other), '.'),
    h('div', { class: 'big-code small-code' }, state.code),
    h('p', {}, 'Check that your partner\'s screen shows these same three signs. If not, one of you typed the code wrong (or has an old version: reload the page).'),
    h('div', { class: 'signs' }, game.fingerprint.map((sg) => signTile(sg, 48))),
    h('div', { class: 'note tips' },
      h('p', {}, '🙈 Keep your screens to yourselves: describe, don\'t show.'),
      h('p', {}, '🗣️ In each room one of you works the mechanism and the other holds the notes. You need each other.'),
      h('p', {}, '🍵 No timer, no game over. Take your time.')),
    h('button', {
      class: 'btn primary',
      onclick: () => {
        audio.unlock();
        if (!state.startedAt) state.startedAt = Date.now();
        saveState();
        roomScreen();
      },
    }, 'Enter the house')));
}

function roomScreen() {
  const room = game.rooms[state.room];
  if (!room) {
    endScreen();
    return;
  }
  keepAwake();
  const P = PUZZLES[room.type];
  const isSolver = room.solver === state.role;
  const ctx = {
    solve: () => doorOpened(room),
    toast,
    onCleanup: (fn) => cleanups.push(fn),
  };
  const body = isSolver ? P.renderSolver(room.data, ctx) : P.renderGuide(room.data, ctx);
  const progress = h('div', { class: 'progress' },
    game.rooms.map((r, i) => h('span', { class: i < state.room ? 'done' : i === state.room ? 'now' : '' })));

  mount(h('main', { class: 'screen room' },
    h('header', { class: 'room-head' },
      h('div', {},
        h('div', { class: 'room-num' }, `Room ${state.room + 1} of ${game.length}`),
        h('h2', {}, room.flavor.room)),
      h('button', { class: 'icon-btn', onclick: () => menu(room, isSolver), 'aria-label': 'Menu' }, '⋯')),
    progress,
    h('p', { class: 'flavor' }, room.flavor.text),
    h('div', { class: `role-line ${isSolver ? 'solver' : 'guide'}` },
      h('strong', {}, isSolver ? '🔧 You work the mechanism' : '📜 You hold the notes'),
      h('span', {}, isSolver ? P.solverHint(room.data) : P.guideHint(room.data))),
    body,
    !isSolver && h('button', { class: 'btn follow', onclick: () => confirmDoor(room) }, 'My partner opened the door →')));
}

function doorOpened(room, skipped = false) {
  if (!skipped) audio.success();
  overlay(
    h('h2', {}, skipped ? 'You squeeze through a side door.' : 'The door swings open!'),
    h('p', {}, 'A sign glows on the door frame. Tell your partner what it is so they can follow you:'),
    h('div', { class: 'big-sign' }, shapeSvg(room.door.shape, room.door.color, { size: 120 })),
    h('p', { class: 'sign-name' }, signName(room.door)),
    h('button', { class: 'btn primary', onclick: advance }, state.room + 1 >= game.length ? 'Step outside →' : 'Step through →'));
}

function confirmDoor(room) {
  overlay(
    h('h2', {}, 'Which sign glows on your partner\'s door?'),
    h('div', { class: 'sign-choices' }, room.doorChoices.map((sg) => {
      const b = h('button', { class: 'sign-btn' }, signTile(sg, 56));
      b.addEventListener('click', () => {
        if (sg === room.door) {
          audio.success();
          advance();
        } else {
          audio.fail();
          shake(b);
          toast('That sign isn\'t on their door. Ask again!');
        }
      });
      return b;
    })),
    h('button', { class: 'btn ghost', onclick: closeOverlay }, 'Not yet'));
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
    h('h2', {}, 'Menu'),
    h('button', { class: 'btn', onclick: () => helpScreen(roomScreen) }, 'How to play'),
    h('button', {
      class: 'btn',
      onclick: () => {
        if (isSolver) doorOpened(room, true);
        else confirmDoor(room);
      },
    }, 'Skip this room'),
    h('p', { class: 'small' }, isSolver
      ? 'Skipping shows you the door sign. Your partner still taps it to follow you.'
      : 'Your partner (who works the mechanism) skips the room on their phone and tells you the door sign.'),
    h('button', { class: 'btn', onclick: () => { closeOverlay(); home(); } }, 'Back to title (progress is saved)'),
    h('button', { class: 'btn ghost', onclick: closeOverlay }, 'Close'));
}

function endScreen() {
  const mins = Math.max(1, Math.round((state.finishedAt - state.startedAt) / 60000));
  mount(h('main', { class: 'screen end' },
    h('div', { class: 'logo' }, '🌅'),
    h('h1', {}, 'You made it out!'),
    h('p', { class: 'tagline' }, `Together you got through all ${game.length} rooms of Echo House in about ${mins} minute${mins > 1 ? 's' : ''}.`),
    h('p', { class: 'center' }, 'Every code builds a different house. Fancy another?'),
    h('button', { class: 'btn primary', onclick: () => { state = null; saveState(); createScreen(); } }, 'New game'),
    h('button', { class: 'btn', onclick: () => { state = null; saveState(); joinScreen(); } }, 'Join a game'),
    h('button', { class: 'btn ghost', onclick: home }, 'Title screen')));
}

function helpScreen(back = home) {
  mount(h('main', { class: 'screen help' },
    backBtn(back),
    h('h2', {}, 'How to play'),
    h('ol', {},
      h('li', {}, 'You each need a phone, and you should be able to hear each other (same couch, or on a call).'),
      h('li', {}, 'One of you taps ', h('strong', {}, 'New game'), ' and reads the code aloud. The other taps ', h('strong', {}, 'Join a game'), ' and types it. Pick different lanterns: Moon and Sun.'),
      h('li', {}, 'Never look at each other\'s screen. Everything is solved by talking.'),
      h('li', {}, 'In every room, one of you ', h('strong', {}, 'works the mechanism'), ' (keypad, levers, map…) and the other ', h('strong', {}, 'holds the notes'), ' (manual, chart, directions…). Roles swap every room.'),
      h('li', {}, 'When the mechanism opens, a sign appears on the door. Tell your partner, who taps it to follow you into the next room.'),
      h('li', {}, 'Stuck? The ⋯ menu lets you skip a room. There is no timer and no game over.')),
    h('p', { class: 'small' }, 'No account, no server: the code alone builds the house on both phones. Some rooms use sound.'),
    h('button', { class: 'btn primary', onclick: back }, 'Got it')));
}

function backBtn(fn, label = '← Back') {
  return h('button', { class: 'back', onclick: fn }, label);
}

// ---------- developer gallery: open index.html?dev ----------

function devScreen() {
  const seedInput = h('input', { class: 'code-input', value: 'dev1' });
  const levelSel = h('select', {}, [0, 1, 2].map((l) => h('option', { value: l }, `Level ${l}`)));
  const typeSel = h('select', {}, PUZZLE_LIST.map((p) => h('option', { value: p.id }, p.name)));
  const out = h('div', { class: 'dev-out' });
  const render = () => {
    const P = PUZZLES[typeSel.value];
    const data = P.generate(new RNG(seedInput.value), Number(levelSel.value));
    const ctx = { solve: () => toast('Solved!'), toast, onCleanup: (fn) => cleanups.push(fn) };
    out.replaceChildren(
      h('section', {}, h('h3', {}, '🔧 Mechanism'), h('p', { class: 'small' }, P.solverHint(data)), P.renderSolver(data, ctx)),
      h('section', {}, h('h3', {}, '📜 Notes'), h('p', { class: 'small' }, P.guideHint(data)), P.renderGuide(data, ctx)),
      h('details', {}, h('summary', {}, 'Answer'), h('pre', {}, JSON.stringify(P.answer(data)))));
  };
  [seedInput, levelSel, typeSel].forEach((el) => el.addEventListener('change', render));
  document.body.classList.add('dev');
  mount(h('main', { class: 'screen' }, h('h2', {}, 'Puzzle gallery'), h('div', { class: 'row' }, typeSel, levelSel, seedInput), out));
  if (params.get('type')) typeSel.value = params.get('type');
  if (params.get('level')) levelSel.value = params.get('level');
  render();
}

const params = new URLSearchParams(location.search);
const joinCode = normalizeCode(params.get('join'));
if (params.has('dev')) devScreen();
else if (joinCode) {
  history.replaceState(null, '', location.pathname);
  roleScreen(joinCode, false);
} else home();
