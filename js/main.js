import { h, shake } from './ui.js';
import { buildGame, normalizeCode, randomCode, codeLength, codeMinutes, codeLives, LENGTHS, TIME_PER_ROOM, LIVES, ROLES, VERSION } from './game.js';
import { startOffer, answerOffer, parsePayload } from './net.js';
import { qrSvg, codeText, scanner } from './qr.js';
import { PUZZLES, PUZZLE_LIST } from './puzzles/index.js';
import { shapeSvg } from './art.js';
import { t, tr, lang, setLang, signName, LANGS } from './i18n.js';
import { RNG } from './rng.js';
import * as audio from './audio.js';

const STORE = 'echo-house:v1';
const app = document.getElementById('app');
let state = loadState(); // { code, role, room, startedAt, finishedAt, timerOff, linked }
let game = null;
// Cleanups of the screen on display, and of the screen being built (screens
// are built before they are mounted, so the two must not be mixed).
let cleanups = [];
let nextCleanups = [];
const onCleanup = (fn) => nextCleanups.push(fn);
let rerender = () => {}; // redraws the current screen (after a language change)

// Each tab keeps its own copy (sessionStorage), so two windows on one computer
// can play both parts; localStorage is the fallback so a phone resumes after
// the browser closes.
function loadState() {
  try {
    const st = JSON.parse(sessionStorage.getItem(STORE) || localStorage.getItem(STORE));
    return st && normalizeCode(st.code) ? st : null;
  } catch {
    return null;
  }
}

function saveState() {
  for (const store of [sessionStorage, localStorage]) {
    try {
      if (state) store.setItem(STORE, JSON.stringify(state));
      else store.removeItem(STORE);
    } catch { /* private mode or full: keep playing */ }
  }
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

// ---------- connected play (phones linked over the local network) ----------

let link = null; // the current net.js link, if any
const statusFns = new Set();
const puzzleFns = new Set();
const connected = () => !!(link && link.open);
const send = (msg) => connected() && link.send(msg);
const notifyStatus = () => statusFns.forEach((fn) => fn());
const onStatus = (fn) => {
  statusFns.add(fn);
  return () => statusFns.delete(fn);
};
const gameKey = () => JSON.stringify(game.fingerprint);

function helloMsg() {
  return {
    t: 'hello', v: VERSION, fp: gameKey(), room: state.room,
    elapsed: state.startedAt ? Date.now() - state.startedAt : null,
    timerOff: !!state.timerOff, finished: !!state.finishedAt,
    mistakes: state.mistakes || null, livesOff: !!state.livesOff,
  };
}

function useLink(l) {
  if (link && link !== l) link.close();
  link = l;
  l.on('open', () => {
    notifyStatus();
    if (state && game) l.send(helloMsg());
  });
  l.on('close', () => {
    if (link !== l) return;
    notifyStatus();
    toast(t('linkLost'));
  });
  l.on('message', onMessage);
}

/** Where to go once the phones are connected. */
function afterLink() {
  notifyStatus();
  if (state.finishedAt) endScreen();
  else if (state.startedAt) roomScreen();
  else lobby();
}

function newLinkedGame(code, role) {
  state = { code, role, room: 0, startedAt: null, finishedAt: null, linked: true };
  saveState();
  game = buildGame(code, { linked: true });
}

/** Moves on to `room` (never back). `tell` also moves the partner's phone. */
function goTo(room, tell) {
  if (room <= state.room) return;
  state.room = room;
  if (state.room >= game.length) state.finishedAt = state.finishedAt || Date.now();
  saveState();
  if (tell) send({ t: 'goto', room });
  if (state.finishedAt) endScreen();
  else roomScreen();
}

function onMessage(m) {
  if (m.t === 'game') { // the partner started a new connected game
    newLinkedGame(m.code, m.role === 'moon' ? 'sun' : 'moon');
    lobby();
    return;
  }
  if (!state || !game) return;
  if (m.t === 'hello') {
    if (m.v !== VERSION || m.fp !== gameKey()) {
      overlay(h('div', { class: 'logo' }, '⚠️'), h('p', {}, t('versionMismatch')),
        h('button', { class: 'btn primary', onclick: closeOverlay }, t('close')));
      return;
    }
    const before = { room: state.room, started: !!state.startedAt, finished: !!state.finishedAt };
    if (m.elapsed != null && (!state.startedAt || Date.now() - state.startedAt < m.elapsed - 1000)) {
      state.startedAt = Date.now() - m.elapsed; // both clocks count from the earliest start
    }
    state.timerOff = state.timerOff || m.timerOff;
    mergeMistakes(m.mistakes, m.livesOff);
    state.room = Math.max(state.room, m.room);
    if (m.finished && !state.finishedAt) {
      state.room = game.length;
      state.finishedAt = Date.now();
    }
    saveState();
    if (state.finishedAt && !before.finished) endScreen();
    else if (state.room !== before.room || (state.startedAt && !before.started)) roomScreen();
    return;
  }
  if (m.t === 'start' && !state.startedAt) {
    audio.unlock();
    state.startedAt = Date.now();
    saveState();
    roomScreen();
  } else if (m.t === 'solved' && m.room === state.room && !doorShowing) {
    doorOpened(game.rooms[state.room], m.skipped, true);
  } else if (m.t === 'goto') {
    goTo(m.room, false);
  } else if (m.t === 'mistake') {
    mergeMistakes(m.mistakes, false);
    saveState();
    notifyLives();
    checkLives();
  } else if (m.t === 'livesOff' && !state.livesOff) {
    state.livesOff = true;
    saveState();
    if (livesOverlay) {
      closeOverlay();
      roomScreen();
    } else notifyLives();
  } else if (m.t === 'p' && m.room === state.room) {
    puzzleFns.forEach((fn) => fn(m.data));
  }
}

/** The first phone: shows its QR code, then scans the reply. */
async function pairHost(back) {
  rerender = () => {};
  const body = h('div', { class: 'pair' }, h('p', { class: 'center' }, t('preparing')));
  let scan = null;
  let session = null;
  let done = false;
  let failTimer = null;
  onCleanup(() => {
    done = true;
    clearTimeout(failTimer);
    if (scan) scan.stop();
    if (session && !session.link.open) session.link.close();
  });
  mount(h('main', { class: 'screen' }, backBtn(back), h('h2', {}, t('pairTitle')), body));
  const playWithout = () => {
    if (!state.startedAt) { // a fresh game: back to reading the code aloud
      state.linked = false;
      saveState();
      game = buildGame(state.code);
      lobby();
    } else roomScreen();
  };
  const fail = () => {
    if (done) return;
    body.replaceChildren(h('p', {}, t('connectFail')),
      h('button', { class: 'btn primary', onclick: () => pairHost(back) }, t('tryAgain')),
      h('button', { class: 'btn ghost', onclick: playWithout }, t('playWithout')));
  };
  try {
    session = await startOffer({
      code: state.code, room: state.room, role: state.role, timerOff: state.timerOff,
      elapsed: state.startedAt ? Date.now() - state.startedAt : null,
    });
  } catch {
    fail();
    return;
  }
  if (done) {
    session.link.close();
    return;
  }
  useLink(session.link);
  session.link.on('open', () => { if (!done) afterLink(); });
  const showQr = () => body.replaceChildren(
    h('p', {}, rich(t('pairHost1'))),
    qrSvg(session.payload),
    codeText(session.payload),
    h('p', {}, t('pairHost2')),
    h('button', { class: 'btn primary', onclick: startScan }, t('scanReply')),
    h('button', { class: 'btn ghost', onclick: playWithout }, t('playWithout')));
  function startScan() {
    scan = scanner({
      hint: t('scanHint'),
      onResult: (text) => {
        const p = parsePayload(text);
        if (!p) toast(t('badQr'));
        else if (p.kind === 'offer' && (!state.startedAt || normalizeCode(p.code) === state.code)) {
          // They're showing their own first code too: this phone joins theirs instead.
          toast(t('switchedJoin'));
          setTimeout(() => joinScan(back, text));
          return true;
        } else if (p.kind !== 'answer' || p.code !== state.code) toast(t('notReply'));
        else {
          body.replaceChildren(h('p', { class: 'center connecting' }, t('connecting')));
          session.accept(p).catch(fail);
          failTimer = setTimeout(() => { if (!session.link.open) fail(); }, 15000);
          return true;
        }
        return false;
      },
    });
    body.replaceChildren(scan.el, h('button', { class: 'btn ghost', onclick: () => { scan.stop(); showQr(); } }, t('cancel')));
  }
  showQr();
}

/** The second phone: scans the first phone's code, then shows its reply.
 *  `scanned`: a code already read (the first phone scanned the other's first code). */
function joinScan(back = joinScreen, scanned = null) {
  rerender = () => {};
  const body = h('div', { class: 'pair' });
  let scan = null;
  let session = null;
  let done = false;
  onCleanup(() => {
    done = true;
    if (scan) scan.stop();
    if (session && !session.link.open) session.link.close();
  });
  mount(h('main', { class: 'screen' }, backBtn(back), h('h2', {}, t('pairTitle')), body));
  const accept = async (offer) => {
    // Take on the other phone's game (keeping our progress if it's the same one).
    const same = state && state.code === offer.code;
    let startedAt = same ? state.startedAt : null;
    if (offer.elapsed != null && (!startedAt || Date.now() - startedAt < offer.elapsed)) startedAt = Date.now() - offer.elapsed;
    state = {
      code: offer.code,
      role: offer.role === 'moon' ? 'sun' : 'moon',
      room: Math.max(offer.room, same ? state.room : 0),
      startedAt,
      finishedAt: same ? state.finishedAt : null,
      timerOff: offer.timerOff || !!(same && state.timerOff),
      mistakes: same ? state.mistakes : undefined,
      livesOff: !!(same && state.livesOff),
      linked: true,
    };
    saveState();
    game = buildGame(state.code, { linked: true });
    body.replaceChildren(h('p', { class: 'center' }, t('preparing')));
    try {
      session = await answerOffer(offer);
    } catch {
      body.replaceChildren(h('p', {}, t('connectFail')), h('button', { class: 'btn primary', onclick: () => joinScan(back) }, t('tryAgain')));
      return;
    }
    if (done) {
      session.link.close();
      return;
    }
    useLink(session.link);
    session.link.on('open', () => { if (!done) afterLink(); });
    body.replaceChildren(h('p', {}, t('pairJoin')), qrSvg(session.payload), codeText(session.payload), h('p', { class: 'center small connecting' }, t('connecting')));
  };
  const take = (text) => {
    const p = parsePayload(text);
    const code = p && normalizeCode(p.code);
    if (p && p.kind === 'answer') toast(t('isReply'));
    else if (!p || !code) toast(t('badQr'));
    else {
      accept({ ...p, code });
      return true;
    }
    return false;
  };
  if (scanned && take(scanned)) return;
  scan = scanner({ hint: t('scanHint'), onResult: take });
  body.replaceChildren(scan.el);
}

function reconnectMenu() {
  const back = () => (state.startedAt ? roomScreen() : lobby());
  overlay(
    h('h2', {}, t('reconnect')),
    h('p', {}, t('reconnectText')),
    h('button', { class: 'btn primary', onclick: () => pairHost(back) }, t('reconnectShow')),
    h('button', { class: 'btn', onclick: () => joinScan(back) }, t('reconnectScan')),
    h('button', { class: 'btn ghost', onclick: closeOverlay }, t('close')));
}

/** 🔗 in the room header: connected or not (tap to reconnect). */
function linkChip() {
  if (!state || !state.linked) return null;
  const el = h('button', { class: 'link-chip' });
  const paint = () => {
    el.classList.toggle('on', connected());
    el.textContent = connected() ? '🔗' : '⚠️';
    el.setAttribute('aria-label', connected() ? t('linkOn') : t('linkOff'));
    el.title = el.getAttribute('aria-label');
  };
  el.addEventListener('click', () => (connected() ? toast(t('linkOn')) : reconnectMenu()));
  paint();
  onCleanup(onStatus(paint));
  return el;
}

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
  game = buildGame(state.code, { linked: !!state.linked });
  if (state.finishedAt) endScreen();
  else if (state.startedAt) roomScreen();
  else lobby();
}

function createScreen(lengthIdx = 1, timeIdx = 0, livesIdx = 0) {
  rerender = () => createScreen(lengthIdx, timeIdx, livesIdx);
  const again = (l, ti, li) => createScreen(l, ti, li);
  const group = (options, selected, pick) => h('div', { class: 'choices' }, options.map(([title, sub], i) => h('button', {
    class: `btn choice${i === selected ? ' selected' : ''}`,
    'aria-pressed': i === selected ? 'true' : 'false',
    onclick: () => pick(i),
  }, h('strong', {}, title), h('small', {}, sub))));
  const lives = h('div', { class: 'lives-pick', role: 'group', 'aria-label': t('livesTitle') }, LIVES.map((n, i) => h('button', {
    class: `btn lives-opt${i === livesIdx ? ' selected' : ''}`,
    'aria-pressed': i === livesIdx ? 'true' : 'false',
    'aria-label': t('livesDesc', n),
    onclick: () => again(lengthIdx, timeIdx, i),
  }, n == null ? '∞' : String(n))));
  const code = () => randomCode(lengthIdx, timeIdx, lang(), Math.random, livesIdx);
  mount(h('main', { class: 'screen' },
    backBtn(home),
    h('h2', {}, t('newGame')),
    h('h3', {}, t('houseSize')),
    group(LENGTHS.map((n, i) => [`${t('sizes')[i]} · ${t('rooms', n)}`, t('durations')[i]]), lengthIdx,
      (i) => again(i, timeIdx, livesIdx)),
    h('h3', {}, t('timeLimit')),
    group(TIME_PER_ROOM.map((perRoom, i) => [t('timeNames')[i], t('timeDesc', perRoom * LENGTHS[lengthIdx])]), timeIdx,
      (i) => again(lengthIdx, i, livesIdx)),
    h('h3', {}, t('livesTitle')),
    lives,
    h('p', { class: 'small center lives-desc' }, t('livesDesc', LIVES[livesIdx])),
    h('button', {
      class: 'btn primary',
      // The house's content language follows the creator's language.
      onclick: () => roleScreen(code(), true),
    }, t('create')),
    h('button', {
      class: 'btn',
      onclick: () => {
        newLinkedGame(code(), 'moon');
        if (connected()) { // already linked: start it on both phones at once
          send({ t: 'game', code: state.code, role: state.role });
          lobby();
        } else pairHost(() => createScreen(lengthIdx, timeIdx, livesIdx));
      },
    }, connected() ? t('createLinkedNow') : t('createLinked')),
    h('p', { class: 'small center' }, t('createLinkedSub'))));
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
    h('button', { class: 'btn primary', onclick: () => joinScan() }, t('scanCode')),
    h('p', { class: 'small' }, t('createLinkedSub')),
    h('p', {}, t('joinIntro')),
    form));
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
    h('p', { class: 'center small' }, `${t('rooms', codeLength(code))} · ${t('limitLabel', codeMinutes(code))} · ${t('livesLabel', codeLives(code))}`),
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
    connected()
      ? [h('p', { class: 'note linked-note' }, t('connectedLobby')), h('p', {}, rich(t('enterTogether')))]
      : [h('p', {}, t('checkSigns')), h('div', { class: 'signs' }, game.fingerprint.map((sg) => signTile(sg, 48))),
        state.linked && h('button', { class: 'btn ghost', onclick: reconnectMenu }, t('reconnect'))],
    h('p', { class: 'center small' }, `${t('rooms', game.length)} · ${t('limitLabel', game.minutes)} · ${t('livesLabel', game.lives)}`),
    h('div', { class: 'note tips' }, h('p', {}, t('tip1')), h('p', {}, t('tip2')),
      h('p', {}, game.minutes ? t('tip3Timed', game.minutes) : t('tip3')),
      game.lives != null && h('p', {}, t('tipLives', game.lives, !connected() && !state.linked))),
    h('button', {
      class: 'btn primary',
      onclick: () => {
        audio.unlock();
        if (!state.startedAt) state.startedAt = Date.now();
        saveState();
        send({ t: 'start' });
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

// ---------- lives (mistakes allowed) ----------

// Each phone counts the mistakes made on it (state.mistakes[role]); connected
// phones share their counts, so the pool is common to both players.
const livesFns = new Set();
const notifyLives = () => livesFns.forEach((fn) => fn());
let livesOverlay = false;

const mistakesMade = () => Object.values(state.mistakes || {}).reduce((a, b) => a + b, 0);

/** Mistakes still allowed (negative once over), or null when they don't count. */
function livesLeft() {
  if (!game || game.lives == null || !state || state.livesOff) return null;
  return game.lives - mistakesMade();
}

function mergeMistakes(theirs, livesOff) {
  if (theirs) {
    state.mistakes = state.mistakes || {};
    for (const [role, n] of Object.entries(theirs)) state.mistakes[role] = Math.max(state.mistakes[role] || 0, n);
  }
  if (livesOff) state.livesOff = true;
}

function registerMistake() {
  if (livesLeft() == null || state.finishedAt) return;
  state.mistakes = state.mistakes || {};
  state.mistakes[state.role] = (state.mistakes[state.role] || 0) + 1;
  saveState();
  send({ t: 'mistake', mistakes: state.mistakes });
  notifyLives();
  checkLives();
}

function checkLives() {
  const left = livesLeft();
  if (left == null || left >= 0 || livesOverlay || doorShowing || !state.startedAt) return;
  livesOverlay = true;
  audio.fail();
  overlay(
    h('div', { class: 'logo' }, '💔'),
    h('h2', {}, t('livesOut')),
    h('p', {}, t('livesOutText')),
    h('button', {
      class: 'btn primary',
      onclick: () => {
        state.livesOff = true;
        saveState();
        send({ t: 'livesOff' });
        livesOverlay = false;
        roomScreen();
      },
    }, t('keepPlayingLives')),
    h('button', { class: 'btn ghost', onclick: () => { livesOverlay = false; closeOverlay(); home(); } }, t('backToTitle')));
}

/** ❤️ in the room header: mistakes still allowed. */
function livesChip() {
  if (!game || game.lives == null) return null;
  const el = h('div', { class: 'lives', role: 'status' });
  let last = null;
  const paint = () => {
    const left = livesLeft();
    if (left == null) {
      el.textContent = '💔';
      el.setAttribute('aria-label', t('livesOffLabel'));
      el.title = t('livesOffLabel');
      return;
    }
    const n = Math.max(0, left);
    el.textContent = `${n ? '❤️' : '🖤'} ${n}`;
    el.classList.toggle('urgent', n === 0);
    el.setAttribute('aria-label', t('livesLeft', n));
    el.title = t('livesLeft', n);
    if (last != null && n < last) shake(el);
    last = n;
  };
  paint();
  livesFns.add(paint);
  onCleanup(() => livesFns.delete(paint));
  return el;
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
    mistake: registerMistake,
    toast,
    onCleanup,
    reconnect: reconnectMenu,
    // Live channel for real-time puzzles (messages stay within this room).
    link: {
      connected,
      send: (data) => send({ t: 'p', room: room.idx, data }),
      on: (fn) => {
        puzzleFns.add(fn);
        return () => puzzleFns.delete(fn);
      },
      onStatus,
    },
  };
  const body = isSolver ? P.renderSolver(room.data, ctx) : P.renderGuide(room.data, ctx);
  // Without a live connection, the guide follows through the door by its sign.
  const follow = !isSolver && h('button', { class: 'btn follow', onclick: () => confirmDoor(room) }, t('partnerOpened'));
  if (follow) {
    follow.hidden = connected();
    onCleanup(onStatus(() => { follow.hidden = connected(); }));
  }
  const progress = h('div', { class: 'progress' },
    game.rooms.map((r, i) => h('span', { class: i < state.room ? 'done' : i === state.room ? 'now' : '' })));

  mount(h('main', { class: 'screen room' },
    h('header', { class: 'room-head' },
      h('div', {},
        h('div', { class: 'room-num' }, t('roomOf', state.room + 1, game.length)),
        h('h2', {}, roomName)),
      h('div', { class: 'head-right' },
        linkChip(),
        livesChip(),
        timerChip(),
        h('button', { class: 'icon-btn', onclick: () => menu(room, isSolver), 'aria-label': t('menu') }, '⋯'))),
    progress,
    h('p', { class: 'flavor' }, flavorText),
    h('div', { class: `role-line ${isSolver ? 'solver' : 'guide'}` },
      h('strong', {}, isSolver ? t('solverRole') : t('guideRole')),
      h('span', {}, isSolver ? P.solverHint(room.data) : P.guideHint(room.data))),
    body,
    follow));
}

function doorOpened(room, skipped = false, remote = false) {
  doorShowing = true;
  if (!skipped) audio.success();
  if (!remote) send({ t: 'solved', room: state.room, skipped });
  if (connected() || remote) {
    overlay(
      h('h2', {}, skipped ? t('sideDoor') : t('doorOpen')),
      h('p', {}, t('doorLinked')),
      h('div', { class: 'logo' }, '🚪'),
      h('button', { class: 'btn primary', onclick: advance }, state.room + 1 >= game.length ? t('stepOutside') : t('stepThrough')));
    return;
  }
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
  goTo(state.room + 1, true);
}

function menu(room, isSolver) {
  overlay(
    h('h2', {}, t('menu')),
    h('div', { class: 'menu-lang' }, h('span', {}, t('language')), langSwitch()),
    h('button', { class: 'btn', onclick: () => helpScreen(roomScreen) }, t('howToPlay')),
    state.linked && !connected() && h('button', { class: 'btn', onclick: reconnectMenu }, t('reconnect')),
    h('button', {
      class: 'btn',
      onclick: () => {
        if (isSolver || connected()) doorOpened(room, true);
        else confirmDoor(room);
      },
    }, t('skipRoom')),
    h('p', { class: 'small' }, connected() ? t('skipLinked') : isSolver ? t('skipSolver') : t('skipGuide')),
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
    game.lives != null && h('p', { class: 'center' }, state.livesOff ? t('endNoLives') : t('endLives', mistakesMade(), game.lives)),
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
  let devClean = [];
  const render = () => {
    devClean.forEach((f) => f());
    devClean = [];
    params.set('type', typeSel.value);
    params.set('level', levelSel.value);
    params.set('seed', seedInput.value);
    const P = PUZZLES[typeSel.value];
    const data = P.generate(new RNG(seedInput.value), Number(levelSel.value), lang());
    // Both halves on one page: the live link simply loops back between them.
    const bus = { solver: new Set(), guide: new Set() };
    const loop = (me, other) => ({
      connected: () => true,
      send: (msg) => setTimeout(() => bus[other].forEach((fn) => fn(msg)), 0),
      on: (fn) => {
        bus[me].add(fn);
        return () => bus[me].delete(fn);
      },
      onStatus: () => () => {},
    });
    const base = { solve: () => toast(t('solved')), mistake: () => toast('(mistake)'), toast, onCleanup: (fn) => devClean.push(fn) };
    out.replaceChildren(
      h('section', {}, h('h3', {}, t('solverRole')), h('p', { class: 'small' }, P.solverHint(data)), P.renderSolver(data, { ...base, link: loop('solver', 'guide') })),
      h('section', {}, h('h3', {}, t('guideRole')), h('p', { class: 'small' }, P.guideHint(data)), P.renderGuide(data, { ...base, link: loop('guide', 'solver') })),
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
