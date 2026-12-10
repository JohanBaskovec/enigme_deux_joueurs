// Twin pans (real time, connected phones only; takes the balance's place):
// a row of figurines sits between two pans. Each player loads only their own
// pan, and each holds half of the weight ledger (some entries lean on the
// partner's half). The scale is locked until someone lets it go, and it must
// come to rest level with every figurine on a pan. The solver's phone keeps
// the state and streams it to the guide.
import { h, s, shake } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { range } from '../rng.js';
import { needsLink, sendTo, listen } from './live.js';

const ICONS = ['🦉', '🐸', '🐌', '🦔', '🐢', '🦆', '🐇', '🦊'];

const T = {
  en: {
    names: ['the owl', 'the frog', 'the snail', 'the hedgehog', 'the turtle', 'the duck', 'the rabbit', 'the fox'],
    direct: (a, v) => `${a} weighs ${v}.`,
    plus: (a, b, k) => `${a} weighs ${k} more than ${b}.`,
    twice: (a, b) => `${a} weighs twice as much as ${b}.`,
    hint: (n) => `Share the ${n} figurines between the two pans so the scale balances, with every figurine on a pan. You can only load your own pan. You each know half of the weights.`,
    yours: 'Your pan',
    theirs: 'Partner\'s pan',
    tap: 'Tap a figurine to put it on your pan; tap it again to take it back.',
    notYours: 'That one is on your partner\'s pan: only they can take it off.',
    release: 'Let go of the scale',
    notAll: 'Every figurine must be on a pan before you let go.',
    tipsYours: 'Your side drops: it\'s too heavy.',
    tipsTheirs: 'Your partner\'s side drops: theirs is too heavy.',
    level: 'Perfectly level!',
    ledger: 'Your half of the ledger',
    ledgerNote: 'Your partner has the other half.',
    locked: '🔒 The scale is locked until someone lets go.',
  },
  fr: {
    names: ['le hibou', 'la grenouille', 'l\'escargot', 'le hérisson', 'la tortue', 'le canard', 'le lapin', 'le renard'],
    direct: (a, v) => `${a} pèse ${v}.`,
    plus: (a, b, k) => `${a} pèse ${k} de plus que ${b}.`,
    twice: (a, b) => `${a} pèse deux fois plus que ${b}.`,
    hint: (n) => `Répartissez les ${n} figurines sur les deux plateaux pour que la balance s'équilibre, sans en laisser aucune. Tu ne peux charger que ton plateau. Chacun de vous connaît la moitié des poids.`,
    yours: 'Ton plateau',
    theirs: 'Plateau de ton partenaire',
    tap: 'Touche une figurine pour la poser sur ton plateau ; touche-la encore pour la reprendre.',
    notYours: 'Celle-là est sur le plateau de ton partenaire : lui seul peut la reprendre.',
    release: 'Lâcher la balance',
    notAll: 'Toutes les figurines doivent être sur un plateau avant de lâcher.',
    tipsYours: 'Ton côté descend : il est trop lourd.',
    tipsTheirs: 'Le côté de ton partenaire descend : le sien est trop lourd.',
    level: 'Parfaitement à niveau !',
    ledger: 'Ta moitié du registre',
    ledgerNote: 'Ton partenaire a l\'autre moitié.',
    locked: '🔒 La balance est bloquée jusqu\'à ce que quelqu\'un la lâche.',
  },
};

const capFirst = (str) => str.charAt(0).toUpperCase() + str.slice(1);

/** How many ways to split the figurines into two equal pans (counting each split once). */
export function splits(values) {
  const n = values.length;
  const total = values.reduce((a, b) => a + b, 0);
  if (total % 2) return 0;
  let count = 0;
  for (let m = 0; m < 1 << n; m++) {
    if (!(m & 1)) continue; // figurine 0 on the first pan: each split counted once
    let sum = 0;
    for (let i = 0; i < n; i++) if (m & (1 << i)) sum += values[i];
    if (sum === total / 2) count++;
  }
  return count;
}

function generate(rng, level) {
  const n = [6, 7, 8][level];
  const relPerSide = [0, 1, 2][level];
  const max = [12, 15, 25][level]; // wider weights keep a single fair split likely
  for (;;) {
    const figures = rng.sample(range(ICONS.length), n);
    const vals = rng.sample(range(max).map((i) => i + 1), n);
    if (splits(vals) !== 1) continue;
    const values = Object.fromEntries(figures.map((f, i) => [f, vals[i]]));
    // Split the ledger in two halves; a few entries lean on the other half.
    const order = rng.shuffle(figures);
    const halves = [order.slice(0, Math.ceil(n / 2)), order.slice(Math.ceil(n / 2))];
    const relational = halves.map((half) => new Set(rng.sample(half, relPerSide)));
    let ok = true;
    const ledgers = halves.map((half, side) => half.map((a) => {
      if (!relational[side].has(a)) return { type: 'direct', a, v: values[a] };
      const others = halves[1 - side].filter((b) => !relational[1 - side].has(b));
      const opts = rng.shuffle(others).flatMap((b) => {
        const out = [];
        if (values[a] === 2 * values[b]) out.push({ type: 'twice', a, b });
        if (values[a] > values[b] && values[a] - values[b] <= 9) out.push({ type: 'plus', a, b, k: values[a] - values[b] });
        return out;
      });
      if (!opts.length) {
        ok = false;
        return null;
      }
      return opts[0];
    }));
    if (!ok) continue;
    // The row on the table is in a different order from either ledger.
    return { row: rng.shuffle(figures), values, ledgers: ledgers.map((l) => rng.shuffle(l)) };
  }
}

const sum = (d, list) => list.reduce((a, f) => a + d.values[f], 0);

function answer(d) {
  const n = d.row.length;
  const total = sum(d, d.row);
  for (let m = 0; m < 1 << n; m++) {
    const left = d.row.filter((_, i) => m & (1 << i));
    if (sum(d, left) * 2 === total && left.includes(d.row[0])) return left;
  }
  return [];
}

/** `left`: the figurines on the left pan (every other one is on the right). */
const check = (d, left) => sum(d, left) * 2 === sum(d, d.row);

function ledgerText(e) {
  const L = tr(T);
  const n = (f) => L.names[f];
  if (e.type === 'direct') return capFirst(L.direct(n(e.a), e.v));
  if (e.type === 'plus') return capFirst(L.plus(n(e.a), n(e.b), e.k));
  return capFirst(L.twice(n(e.a), n(e.b)));
}

/**
 * Both phones show the same scale; `me` is 'L' (solver) or 'R' (guide).
 * The solver's phone owns `pans` (figurine → 'L' | 'R' | absent).
 */
function render(d, ctx, me) {
  const L = tr(T);
  const owner = me === 'L';
  const pans = {};
  let done = false;
  let locked = 0; // cooldown after a failed release (ms timestamp)
  const leftItems = s('text', { x: 0, y: 12, class: 'pans-items', 'text-anchor': 'middle' });
  const rightItems = s('text', { x: 0, y: 12, class: 'pans-items', 'text-anchor': 'middle' });
  const leftPan = s('g', {});
  const rightPan = s('g', {});
  const beam = s('line', { class: 'scale-beam' });
  const peg = s('text', { x: 100, y: 52, class: 'pans-peg', 'text-anchor': 'middle' }, '🔒');
  const pan = (g, items, label) => g.append(
    s('line', { x1: -26, y1: 22, x2: 0, y2: -30, class: 'scale-string' }),
    s('line', { x1: 26, y1: 22, x2: 0, y2: -30, class: 'scale-string' }),
    s('path', { d: 'M-34 22 Q0 42 34 22 Z', class: 'scale-pan' }),
    s('g', { transform: 'translate(0 6)' }, items),
    s('text', { x: 0, y: 50, class: 'pans-label', 'text-anchor': 'middle' }, label));
  pan(leftPan, leftItems, me === 'L' ? L.yours : L.theirs);
  pan(rightPan, rightItems, me === 'R' ? L.yours : L.theirs);
  const svg = s('svg', { viewBox: '0 0 200 160', class: 'scale pans-scale' },
    s('path', { d: 'M100 34 L100 128 M74 128 H126', class: 'scale-stand' }),
    s('path', { d: 'M92 26 L100 16 L108 26 Z', class: 'scale-stand' }),
    beam, leftPan, rightPan, peg,
    s('circle', { cx: 100, cy: 34, r: 4, class: 'scale-pin' }));
  let angle = 0;
  const place = (a) => {
    const rad = (a * Math.PI) / 180;
    const dx = 66 * Math.cos(rad);
    const dy = 66 * Math.sin(rad);
    beam.setAttribute('x1', 100 - dx);
    beam.setAttribute('y1', 34 - dy);
    beam.setAttribute('x2', 100 + dx);
    beam.setAttribute('y2', 34 + dy);
    leftPan.setAttribute('transform', `translate(${100 - dx} ${64 - dy})`);
    rightPan.setAttribute('transform', `translate(${100 + dx} ${64 + dy})`);
  };
  let anim = 0;
  const tilt = (to) => {
    const from = angle;
    const t0 = performance.now();
    const id = ++anim;
    const step = (now) => {
      if (id !== anim) return;
      const k = Math.min(1, (now - t0) / 600);
      angle = from + (to - from) * (1 - (1 - k) ** 3);
      place(angle);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  place(0);

  const status = h('p', { class: 'pans-status' }, L.locked);
  const say = (msg) => { status.textContent = msg; };
  const row = h('div', { class: 'figurines pans-row' });
  const go = h('button', { class: 'btn primary' }, L.release);
  const buttons = Object.fromEntries(d.row.map((f) => {
    const b = h('button', { class: 'figurine' }, ICONS[f]);
    b.addEventListener('click', () => {
      audio.unlock();
      if (pans[f] && pans[f] !== me) {
        ctx.toast(L.notYours);
        return;
      }
      if (owner) apply('L', f);
      else sendTo(ctx, { req: 'tap', f });
    });
    return [f, b];
  }));
  row.append(...Object.values(buttons));
  const paint = () => {
    const on = (side) => d.row.filter((f) => pans[f] === side).map((f) => ICONS[f]);
    const fill = (el, list) => {
      el.replaceChildren(...[list.slice(0, 4), list.slice(4)].filter((x) => x.length)
        .map((part, i) => s('tspan', { x: 0, dy: i ? -14 : 0 }, part.join(''))));
    };
    fill(leftItems, on('L'));
    fill(rightItems, on('R'));
    for (const f of d.row) {
      const b = buttons[f];
      b.classList.toggle('on', pans[f] === me);
      b.classList.toggle('theirs', !!pans[f] && pans[f] !== me);
    }
  };
  paint();

  // ---- the owner's side: applies every move and tells the other phone ----
  const broadcast = (ev = null, extra = {}) => {
    if (owner) sendTo(ctx, { st: { ...pans }, ev, ...extra });
  };
  function apply(side, f) {
    if (done) return;
    if (pans[f] && pans[f] !== side) return;
    if (pans[f]) delete pans[f];
    else pans[f] = side;
    audio.click();
    if (angle !== 0) tilt(0);
    say(L.locked);
    paint();
    broadcast();
  }
  function release() {
    if (done || Date.now() < locked) return;
    audio.unlock();
    if (d.row.some((f) => !pans[f])) {
      broadcast('notAll');
      ctx.toast(L.notAll);
      return;
    }
    const left = d.row.filter((f) => pans[f] === 'L');
    const diff = sum(d, left) * 2 - sum(d, d.row); // > 0: the left pan is heavier
    if (diff === 0) {
      done = true;
      tilt(0);
      say(L.level);
      broadcast('win');
      setTimeout(() => ctx.solve(), 700);
      return;
    }
    locked = Date.now() + 2500;
    audio.fail();
    ctx.mistake();
    shake(go);
    const a = diff > 0 ? -12 : 12;
    tilt(a);
    say(diff > 0 ? L.tipsYours : L.tipsTheirs);
    broadcast('tilt', { a });
  }
  go.addEventListener('click', () => (owner ? release() : sendTo(ctx, { req: 'release' })));

  listen(ctx, (m) => {
    if (owner) {
      if (m.req === 'tap') apply('R', m.f);
      else if (m.req === 'release') release();
      else if (m.req === 'sync') broadcast();
      return;
    }
    if (m.st) {
      for (const f of d.row) delete pans[f];
      Object.assign(pans, m.st);
      paint();
    }
    if (m.ev === 'tilt') {
      audio.fail();
      tilt(m.a);
      say(m.a < 0 ? L.tipsTheirs : L.tipsYours); // the guide owns the right pan
    } else if (m.ev === 'win') {
      tilt(0);
      say(L.level);
    } else if (m.ev === 'notAll') ctx.toast(L.notAll);
    else if (m.st) {
      if (angle !== 0) tilt(0);
      say(L.locked);
    }
  });
  const offline = needsLink(ctx, () => (owner ? broadcast() : sendTo(ctx, { req: 'sync' })));
  setTimeout(() => (owner ? broadcast() : sendTo(ctx, { req: 'sync' })), 0);

  const ledger = d.ledgers[me === 'L' ? 0 : 1];
  return h('div', { class: 'puzzle pans' }, offline, svg, status,
    h('p', { class: 'small center' }, L.tap), row, go,
    note(h('h3', {}, L.ledger),
      h('ul', { class: 'clues ledger' }, ledger.map((e) => h('li', {}, h('span', { class: 'ledger-icon' }, ICONS[e.a]), ' ', ledgerText(e)))),
      h('p', { class: 'small' }, L.ledgerNote)));
}

export default {
  id: 'pans',
  name: 'Twin pans',
  realtime: true,
  replaces: 'balance',
  flavor: [
    { en: ['The Market Hall', 'A great brass scale stands between two stalls. The shutter only lifts when it hangs level.'],
      fr: ['La Halle du marché', 'Une grande balance de laiton trône entre deux étals. Le rideau ne se lève que si elle est à niveau.'] },
    { en: ['The Toy Workshop', 'Carved wooden figurines and a scale with two big pans, one on each side of the bench.'],
      fr: ['L\'Atelier de jouets', 'Des figurines en bois sculpté et une balance à deux grands plateaux, un de chaque côté de l\'établi.'] },
    { en: ['The Apothecary', 'Everything here must be weighed exactly, and the scale is far too wide for one person.'],
      fr: ['L\'Apothicairerie', 'Ici, tout doit être pesé au gramme près, et la balance est bien trop large pour une seule personne.'] },
  ],
  generate,
  answer,
  answerText: (d) => { const l = answer(d); return `Left pan: ${l.map((f) => ICONS[f]).join(' ')} · right pan: ${d.row.filter((f) => !l.includes(f)).map((f) => ICONS[f]).join(' ')} (or swapped)`; },
  check,
  solverHint: (d) => tr(T).hint(d.row.length),
  guideHint: (d) => tr(T).hint(d.row.length),
  renderSolver: (d, ctx) => render(d, ctx, 'L'),
  renderGuide: (d, ctx) => render(d, ctx, 'R'),
};
