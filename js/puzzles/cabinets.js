// Twin cabinets (real time): each phone shows one of two curio cabinets
// that are supposed to be identical. A few things differ: an object swapped,
// missing, upside down, or on a stand of another colour. The players compare
// out loud and either of them taps the differences; a difference found on one
// phone lights up on both. The solver's phone keeps the score.
import { h, shake } from '../ui.js';
import { note } from '../widgets.js';
import { PALETTE } from '../art.js';
import * as audio from '../audio.js';
import { range } from '../rng.js';
import { tr } from '../i18n.js';
import { needsLink, sendTo, listen } from './live.js';

// Objects in the cabinets; ITEMS[k] has a look-alike in TWINS (used for the
// subtle swaps on hard rooms).
const TWINS = [
  ['🍎', '🍏'], ['☕', '🍵'], ['📕', '📘'], ['⏰', '⌚'], ['🐚', '🦪'], ['🎩', '👒'],
  ['🗝️', '🔑'], ['🧸', '🐻'], ['🍄', '🌰'], ['🕯️', '🪔'], ['🦉', '🐦'], ['🎻', '🎸'],
];
const OTHERS = ['🏺', '🪴', '🔮', '🪶', '🧭', '🎲', '🪆', '🧵', '🐢', '🪁', '🌵', '🎀', '🔭', '⚓'];
const ITEMS = [...TWINS.map(([a]) => a), ...OTHERS];
const NO_FLIP = new Set(['🔮', '🎲', '🧵', '🎀', '🌰', '🪁']); // look the same upside down (or nearly)
const STANDS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'];

const T = {
  en: {
    hint: (n) => `Your partner has the twin of this cabinet. The collector swore they were identical, but ${n} things differ: an object swapped, missing, upside down, or on a stand of another colour. Compare out loud and tap the differences: either of you can. A wrong tap costs a mistake.`,
    yours: 'Your cabinet',
    found: (k, n) => `Differences found: ${k} / ${n}`,
    yes: 'A difference!',
    nope: 'No, those two are the same. Look again…',
    partnerYes: 'Your partner found one!',
    done: 'Every difference found!',
    note: 'Shelves are counted from the top, places from the left. Tap anything that differs from your partner\'s cabinet; what one of you finds lights up on both phones.',
  },
  fr: {
    hint: (n) => `Ton partenaire a la jumelle de cette vitrine. Le collectionneur jurait qu'elles étaient identiques, mais ${n} choses diffèrent : un objet échangé, absent, à l'envers, ou sur un socle d'une autre couleur. Comparez à voix haute et touchez les différences : l'un ou l'autre, peu importe. Une erreur coûte une vie.`,
    yours: 'Ta vitrine',
    found: (k, n) => `Différences trouvées : ${k} / ${n}`,
    yes: 'Une différence !',
    nope: 'Non, ces deux-là sont pareils. Regardez encore…',
    partnerYes: 'Ton partenaire en a trouvé une !',
    done: 'Toutes les différences sont trouvées !',
    note: 'Les étagères se comptent depuis le haut, les places depuis la gauche. Touche tout ce qui diffère de la vitrine de ton partenaire ; ce que l\'un trouve s\'allume sur les deux téléphones.',
  },
};

const LEVELS = [
  { cols: 4, rows: 3, n: 3, kinds: ['swap', 'gone', 'stand'] },
  { cols: 5, rows: 3, n: 4, kinds: ['swap', 'gone', 'stand', 'flip'] },
  { cols: 5, rows: 4, n: 5, kinds: ['twin', 'gone', 'stand', 'flip', 'twin'] },
];

function generate(rng, level) {
  const cfg = LEVELS[level];
  const size = cfg.cols * cfg.rows;
  const items = rng.sample(ITEMS, size);
  const base = items.map((e) => ({ e, c: rng.pick(STANDS), up: false }));
  const a = base.map((x) => ({ ...x }));
  const b = base.map((x) => ({ ...x }));
  const diffs = rng.sample(range(size), cfg.n).sort((x, y) => x - y);
  const kinds = rng.shuffle(cfg.kinds);
  const unused = ITEMS.filter((e) => !items.includes(e));
  diffs.forEach((cell, k) => {
    let kind = kinds[k % kinds.length];
    const twin = TWINS.find(([x]) => x === base[cell].e);
    if (kind === 'twin' && !twin) kind = 'swap';
    if (kind === 'flip' && NO_FLIP.has(base[cell].e)) kind = 'stand';
    const side = rng.chance(0.5) ? a : b; // which cabinet is the odd one
    if (kind === 'swap') side[cell].e = unused.splice(rng.int(0, unused.length - 1), 1)[0];
    else if (kind === 'twin') side[cell].e = twin[1];
    else if (kind === 'gone') side[cell].e = null;
    else if (kind === 'flip') side[cell].up = true;
    else side[cell].c = rng.pick(STANDS.filter((c) => c !== base[cell].c));
  });
  return { cols: cfg.cols, rows: cfg.rows, a, b, diffs };
}

const same = (x, y) => x.e === y.e && x.c === y.c && x.up === y.up;
const answer = (d) => [...d.diffs];
const check = (d, cells) => cells.length === d.diffs.length && d.diffs.every((c) => cells.includes(c));

function render(d, ctx, me) {
  const L = tr(T);
  const owner = me === 's';
  const mine = owner ? d.a : d.b;
  let found = [];
  let done = false;
  let calm = 0; // no taps until then, after a wrong one

  const count = h('p', { class: 'cab-count' });
  const status = h('p', { class: 'cab-status' });
  const cells = mine.map((x, i) => h('button', { class: 'cab-cell', onclick: () => tap(i) },
    h('span', { class: `cab-item${x.up ? ' up' : ''}` }, x.e || ''),
    h('span', { class: 'cab-stand', style: { background: PALETTE[x.c] } })));
  const grid = h('div', { class: 'cab-grid', style: { gridTemplateColumns: `repeat(${d.cols}, 1fr)` } }, cells);
  const paint = () => {
    cells.forEach((el, i) => el.classList.toggle('found', found.includes(i)));
    count.textContent = L.found(found.length, d.diffs.length);
  };
  let holdUntil = 0;
  const say = (msg) => {
    status.textContent = msg;
    holdUntil = Date.now() + 2200;
    setTimeout(() => { if (Date.now() >= holdUntil && !done) status.textContent = ''; }, 2300);
  };
  const show = (ev, cell, by) => {
    paint();
    if (ev === 'yes' || ev === 'win') {
      audio.chime(660 + found.length * 80);
      if (ev === 'win') {
        audio.success();
        status.textContent = L.done;
      } else say(by === me ? L.yes : L.partnerYes);
    } else if (ev === 'nope' && by === me) {
      audio.fail();
      shake(cells[cell]);
      say(L.nope);
      calm = Date.now() + 1500;
    }
  };

  // ---- the score, kept by the solver's phone ----
  const broadcast = (ev = null, cell = null, by = null) => sendTo(ctx, { found, ev, cell, by });
  const judge = (cell, by) => {
    if (done || found.includes(cell)) return;
    let ev;
    if (d.diffs.includes(cell) && !same(d.a[cell], d.b[cell])) {
      found = [...found, cell];
      ev = found.length === d.diffs.length ? 'win' : 'yes';
      if (ev === 'win') {
        done = true;
        setTimeout(() => ctx.solve(), 1300);
      }
    } else {
      ev = 'nope';
      ctx.mistake();
    }
    show(ev, cell, by);
    broadcast(ev, cell, by);
  };
  function tap(i) {
    audio.unlock();
    if (done || found.includes(i) || Date.now() < calm) return;
    if (owner) judge(i, 's');
    else sendTo(ctx, { tap: i });
  }

  listen(ctx, (m) => {
    if (owner) {
      if (m.tap != null) judge(m.tap, 'g');
      if (m.sync) broadcast(done ? 'win' : null);
      return;
    }
    if (!m.found) return;
    found = m.found;
    if (m.ev === 'win') done = true;
    show(m.ev, m.cell, m.by);
  });
  const hello = () => (owner ? broadcast(done ? 'win' : null) : sendTo(ctx, { sync: 1 }));
  const offline = needsLink(ctx, hello);
  setTimeout(hello, 0);
  paint();

  return h('div', { class: 'puzzle cabinets' }, offline, count,
    h('div', { class: 'cab-frame' }, h('div', { class: 'cab-title' }, L.yours), grid),
    status, note(h('p', { class: 'small' }, L.note)));
}

export default {
  id: 'cabinets',
  name: 'Twin cabinets',
  realtime: true,
  flavor: [
    { en: ['The Curio Room', 'Two glass cabinets face each other, filled with the collector\'s treasures. Someone has been tampering with one of them.'],
      fr: ['Le Cabinet de curiosités', 'Deux vitrines se font face, pleines des trésors du collectionneur. Quelqu\'un a trafiqué l\'une d\'elles.'] },
    { en: ['The Antique Shop', 'The owner keeps two identical displays, one for each window. At least, they used to be identical.'],
      fr: ['La Boutique d\'antiquités', 'Le patron garde deux présentoirs identiques, un par vitrine. Du moins, ils l\'étaient.'] },
    { en: ['The Museum Wing', 'The original and its copy, side by side. The forger was good, but not perfect.'],
      fr: ['L\'Aile du musée', 'L\'original et sa copie, côte à côte. Le faussaire était doué, mais pas parfait.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Different: ${d.diffs.map((c) => `shelf ${Math.floor(c / d.cols) + 1}, place ${(c % d.cols) + 1}`).join(' · ')}`,
  check,
  _same: same,
  solverHint: (d) => tr(T).hint(d.diffs.length),
  guideHint: (d) => tr(T).hint(d.diffs.length),
  renderSolver: (d, ctx) => render(d, ctx, 's'),
  renderGuide: (d, ctx) => render(d, ctx, 'g'),
};
