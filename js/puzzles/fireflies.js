// Firefly night (real time, connected phones only): fireflies light up here
// and there over a dark meadow for a few seconds. Only the guide sees them
// glow, and their colours; only the solver knows which colours the jar
// needs, and taps the squares to catch them. The solver's phone runs the
// meadow's clock.
import { h, shake } from '../ui.js';
import { note } from '../widgets.js';
import { PALETTE } from '../art.js';
import * as audio from '../audio.js';
import { range } from '../rng.js';
import { tr, colorName } from '../i18n.js';
import { needsLink, sendTo, listen } from './live.js';

const COLORS = ['yellow', 'green', 'blue', 'red'];
const COLS = 'ABCDE';

const T = {
  en: {
    solver: 'The meadow is pitch dark to you. Your partner sees the fireflies glow, and where. You know which ones the jar needs: tap a square to catch the firefly there, but only the right colours!',
    guide: 'You see the fireflies glow over the meadow, and their colours. Your partner can\'t see them, but knows which colours the jar needs, and catches them by tapping the squares you call out ("B3!").',
    jar: 'The jar needs',
    caught: 'Caught so far',
    start: '🌙 Let the night begin',
    waiting: 'Waiting for night to fall…',
    got: (c) => `Caught a ${c} firefly!`,
    wrong: (c) => `Oh no, a ${c} one: the jar doesn't want it. It flies off.`,
    miss: 'Nothing there… just the night.',
    done: 'The jar glows with all its fireflies!',
    meadow: 'The meadow',
    guideNote: 'Each firefly glows for a few seconds and then goes dark. Your partner knows which colours the jar needs: ask!',
    solverNote: 'Squares are called by their letter and number, like B3.',
  },
  fr: {
    solver: 'Pour toi, la prairie est noire. Ton partenaire voit les lucioles briller, et où. Toi, tu sais lesquelles il faut dans le bocal : touche une case pour attraper la luciole qui s\'y trouve, mais seulement les bonnes couleurs !',
    guide: 'Tu vois les lucioles briller sur la prairie, et leurs couleurs. Ton partenaire ne les voit pas, mais sait quelles couleurs il faut dans le bocal, et les attrape en touchant les cases que tu annonces (« B3 ! »).',
    jar: 'Le bocal attend',
    caught: 'Attrapées jusqu\'ici',
    start: '🌙 Que la nuit commence',
    waiting: 'En attendant la nuit…',
    got: (c) => `Une luciole ${c} attrapée !`,
    wrong: (c) => `Oh non, une ${c} : le bocal n'en veut pas. Elle s'envole.`,
    miss: 'Rien ici… juste la nuit.',
    done: 'Le bocal brille de toutes ses lucioles !',
    meadow: 'La prairie',
    guideNote: 'Chaque luciole brille quelques secondes puis s\'éteint. Ton partenaire sait quelles couleurs il faut dans le bocal : demande !',
    solverNote: 'Les cases s\'appellent par leur lettre et leur numéro, comme B3.',
  },
};

const LEVELS = [
  { g: 4, pool: 3, want: [2, 2], every: 1700, life: 4200 },
  { g: 5, pool: 4, want: [2, 2, 1], every: 1400, life: 3600 },
  { g: 5, pool: 4, want: [2, 2, 2], every: 1150, life: 3000 },
];

function generate(rng, level) {
  const cfg = LEVELS[level];
  const pool = rng.shuffle(COLORS).slice(0, cfg.pool);
  const want = cfg.want.map((n, i) => [pool[i], n]);
  const n = 36;
  for (;;) {
    const spawns = [];
    for (let i = 0; i < n; i++) {
      const t = i * cfg.every + rng.int(0, 300);
      // Not on a square that's still glowing.
      const busy = spawns.filter((sp) => sp.t + cfg.life > t - 400).map((sp) => sp.c);
      const c = rng.pick(range(cfg.g * cfg.g).filter((x) => !busy.includes(x)));
      spawns.push({ t, c, col: rng.pick(pool) });
    }
    const counts = Object.fromEntries(pool.map((col) => [col, spawns.filter((sp) => sp.col === col).length]));
    if (want.some(([col, k]) => counts[col] < k + 3)) continue;
    if (pool.some((col) => counts[col] < 4)) continue;
    return { g: cfg.g, life: cfg.life, period: n * cfg.every + 300 + cfg.life + 400, want, spawns };
  }
}

/** The fireflies glowing at time ms (since night fell), with their keys. */
export function glowing(d, ms) {
  const loop = Math.floor(ms / d.period);
  const x = ms - loop * d.period;
  const out = [];
  d.spawns.forEach((sp, i) => {
    for (const [lp, off] of [[loop, 0], [loop - 1, d.period]]) {
      const age = x + off - sp.t;
      if (lp >= 0 && age >= 0 && age < d.life) out.push({ ...sp, key: lp * d.spawns.length + i, left: d.life - age });
    }
  });
  return out;
}

const answer = (d) => d.want.flatMap(([col, k]) => Array(k).fill(col));
const check = (d, jar) => d.want.every(([col, k]) => jar.filter((c) => c === col).length === k) && jar.length === answer(d).length;

const cellName = (d, c) => `${COLS[c % d.g]}${Math.floor(c / d.g) + 1}`;

function meadow(d, onTap) {
  const cells = range(d.g * d.g).map((c) => h(onTap ? 'button' : 'div', {
    class: 'ff-cell',
    onclick: onTap ? () => onTap(c) : null,
  }, h('span', { class: 'ff-name' }, cellName(d, c)), h('span', { class: 'ff-bug' })));
  const head = (txt) => h('div', { class: 'ff-head' }, txt);
  const grid = h('div', { class: 'ff-grid', style: { gridTemplateColumns: `1.4em repeat(${d.g}, 1fr)` } },
    head(''), range(d.g).map((x) => head(COLS[x])),
    range(d.g).map((y) => [head(String(y + 1)), cells.slice(y * d.g, (y + 1) * d.g)]));
  return { grid, cells };
}

function jarRow(d, jar, showWanted) {
  const slots = [];
  if (showWanted) {
    const left = [...jar];
    for (const col of answer(d)) {
      const i = left.indexOf(col);
      if (i >= 0) left.splice(i, 1);
      slots.push(h('span', { class: `ff-slot${i >= 0 ? ' full' : ''}`, style: { '--c': PALETTE[col] } }));
    }
  } else jar.forEach((col) => slots.push(h('span', { class: 'ff-slot full', style: { '--c': PALETTE[col] } })));
  return slots;
}

function render(d, ctx, me) {
  const L = tr(T);
  const owner = me === 's';
  let base = null; // performance.now() when night fell (on this phone's clock)
  let caught = new Set();
  let jar = [];
  let done = false;

  const status = h('p', { class: 'ff-status' }, L.waiting);
  const jarEl = h('div', { class: 'ff-jar' });
  const startBtn = h('button', { class: 'btn primary', onclick: () => {
    audio.unlock();
    if (owner) begin();
    else sendTo(ctx, { req: 'start' });
  } }, L.start);
  const now = () => (base == null ? 0 : performance.now() - base);
  const paintJar = () => jarEl.replaceChildren(...jarRow(d, jar, owner));
  let holdUntil = 0;
  const say = (msg) => {
    status.textContent = msg;
    holdUntil = Date.now() + 2200;
  };
  const show = (ev, col) => {
    paintJar();
    startBtn.hidden = base != null || done;
    if (ev === 'got') {
      audio.chime(880);
      say(L.got(colorName(col, 'f')));
    } else if (ev === 'wrong') {
      audio.fail();
      shake(jarEl);
      say(L.wrong(colorName(col, 'f')));
    } else if (ev === 'miss') say(L.miss);
    else if (ev === 'win') {
      audio.success();
      status.textContent = L.done;
    } else if (base != null && Date.now() > holdUntil && !done) status.textContent = '';
  };

  const flash = (cell, col) => {
    const el = view.cells[cell];
    el.style.setProperty('--c', col ? PALETTE[col] : '#ffffff40');
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  };

  // ---- the meadow, run by the solver's phone ----
  const broadcast = (ev = null, extra = {}) => sendTo(ctx, { T: base == null ? null : now(), caught: [...caught], jar, ev, ...extra });
  function begin() {
    if (base != null || done || !(ctx.link && ctx.link.connected())) return;
    base = performance.now();
    show(null);
    broadcast();
  }
  const tap = (cell) => {
    audio.unlock();
    if (done || base == null) return;
    const fly = glowing(d, now()).find((f) => f.c === cell && !caught.has(f.key));
    if (!fly) {
      audio.click();
      flash(cell, null);
      show('miss');
      return;
    }
    caught.add(fly.key);
    const need = answer(d).filter((c) => c === fly.col).length - jar.filter((c) => c === fly.col).length;
    let ev = 'got';
    if (need > 0) jar.push(fly.col);
    else {
      ev = 'wrong';
      ctx.mistake();
    }
    if (check(d, jar)) {
      done = true;
      ev = ev === 'got' ? 'win' : ev;
      setTimeout(() => ctx.solve(), 1200);
    }
    flash(cell, fly.col);
    show(ev === 'win' ? 'got' : ev, fly.col);
    if (ev === 'win') setTimeout(() => show('win'), 600);
    broadcast(ev, { cell, col: fly.col });
  };

  const view = meadow(d, owner ? tap : null);
  // The guide's meadow glows; it follows the solver's clock.
  if (!owner) {
    const iv = setInterval(() => {
      const lit = base == null || done ? [] : glowing(d, now()).filter((f) => !caught.has(f.key));
      view.cells.forEach((el, c) => {
        const f = lit.find((x) => x.c === c);
        el.classList.toggle('glow', !!f);
        el.classList.toggle('fading', !!f && f.left < 900);
        if (f) el.style.setProperty('--c', PALETTE[f.col]);
      });
    }, 100);
    ctx.onCleanup(() => clearInterval(iv));
  } else {
    // Keep the guide's clock in step.
    const iv = setInterval(() => { if (base != null && !done) broadcast(); }, 3000);
    ctx.onCleanup(() => clearInterval(iv));
  }

  listen(ctx, (m) => {
    if (owner) {
      if (m.req === 'start') begin();
      if (m.sync) broadcast(done ? 'win' : null);
      return;
    }
    if (!('T' in m)) return;
    base = m.T == null ? null : performance.now() - m.T;
    caught = new Set(m.caught);
    jar = m.jar;
    if (m.ev === 'win') done = true;
    if (m.cell != null) flash(m.cell, m.col);
    if (m.ev === 'win') {
      show('got', m.col);
      setTimeout(() => show('win'), 600);
    } else show(m.ev, m.col);
  });
  const hello = () => (owner ? broadcast(done ? 'win' : null) : sendTo(ctx, { sync: 1 }));
  const offline = needsLink(ctx, hello);
  setTimeout(hello, 0);
  show(null);

  return h('div', { class: `puzzle fireflies${owner ? ' ff-dark' : ''}` }, offline,
    h('p', { class: 'small center' }, owner ? L.jar : L.caught), jarEl,
    view.grid, status, startBtn,
    note(h('p', { class: 'small' }, owner ? L.solverNote : L.guideNote)));
}

export default {
  id: 'fireflies',
  name: 'Firefly night',
  realtime: true,
  flavor: [
    { en: ['The Summer Meadow', 'Warm grass, crickets, and little lights blinking on and off over the field.'],
      fr: ['La Prairie d\'été', 'De l\'herbe tiède, des grillons, et des petites lumières qui clignotent au-dessus du champ.'] },
    { en: ['The Orchard at Night', 'Between the apple trees, fireflies of every colour drift and blink.'],
      fr: ['Le Verger la nuit', 'Entre les pommiers, des lucioles de toutes les couleurs flottent et clignotent.'] },
    { en: ['The Glasshouse', 'The lamps are out. In the dark, among the ferns, tiny coloured lights come and go.'],
      fr: ['La Serre', 'Les lampes sont éteintes. Dans le noir, parmi les fougères, de minuscules lumières colorées vont et viennent.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Catch: ${d.want.map(([c, k]) => `${k} ${c}`).join(', ')}`,
  check,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,
  renderSolver: (d, ctx) => render(d, ctx, 's'),
  renderGuide: (d, ctx) => render(d, ctx, 'g'),
};
