// Stepping stones: the solver sees a pond of numbered, colored stones and
// must hop across; the guide knows which stones are safe. Exactly the stones
// of one path are safe, so the rules lead to a single way across.
import { h, s } from '../ui.js';
import { note } from '../widgets.js';
import { PALETTE } from '../art.js';
import * as audio from '../audio.js';
import { tr, colorName } from '../i18n.js';

const COLORS = ['red', 'blue', 'green', 'yellow'];

const T = {
  en: {
    atom: {
      color: (a) => `is ${colorName(a.v)}`,
      even: () => 'shows an even number',
      odd: () => 'shows an odd number',
      gt: (a) => `shows a number bigger than ${a.v}`,
      lt: (a) => `shows a number smaller than ${a.v}`,
    },
    base: (x) => `A stone is safe if it ${x}.`,
    excl: (x) => `But never step on a stone that ${x}.`,
    frog: 'A stone with a frog on it is always safe. Frogs know best.',
    solver: 'Cross the pond from the near bank (bottom) to the far bank (top), hopping to a stone next to you: up, down, left or right. Your partner knows which stones are safe.',
    guide: 'You know which stones are safe. Your partner sees the stones (their color and number) and must hop from the bottom row to the top row. Only one path is safe.',
    note: 'Your partner hops from stone to stone: up, down, left or right, never diagonally.',
    rules: 'The ferryman\'s advice',
    splash: 'Splash! That stone wobbled. Back to the bank.',
    far: 'Too far to jump: hop to a stone right next to you.',
    start: 'Start from a stone in the bottom row.',
    bank: 'Near bank',
    farBank: 'Far bank',
  },
  fr: {
    atom: {
      color: (a) => `est ${colorName(a.v, 'f')}`,
      even: () => 'porte un nombre pair',
      odd: () => 'porte un nombre impair',
      gt: (a) => `porte un nombre plus grand que ${a.v}`,
      lt: (a) => `porte un nombre plus petit que ${a.v}`,
    },
    base: (x) => `Une pierre est sûre si elle ${x}.`,
    excl: (x) => `Mais ne marche jamais sur une pierre qui ${x}.`,
    frog: 'Une pierre avec une grenouille dessus est toujours sûre. Les grenouilles savent.',
    solver: 'Traverse l\'étang de la rive proche (en bas) à la rive d\'en face (en haut), en sautant sur une pierre voisine : en haut, en bas, à gauche ou à droite. Ton partenaire sait quelles pierres sont sûres.',
    guide: 'Tu sais quelles pierres sont sûres. Ton partenaire voit les pierres (leur couleur et leur nombre) et doit sauter de la rangée du bas à celle du haut. Un seul chemin est sûr.',
    note: 'Ton partenaire saute de pierre en pierre : en haut, en bas, à gauche ou à droite, jamais en diagonale.',
    rules: 'Les conseils du passeur',
    splash: 'Plouf ! La pierre a basculé. Retour sur la rive.',
    far: 'Trop loin pour sauter : vise une pierre juste à côté.',
    start: 'Commence par une pierre de la rangée du bas.',
    bank: 'Rive proche',
    farBank: 'Rive d\'en face',
  },
};

function testAtom(a, st) {
  switch (a.k) {
    case 'color': return st.color === a.v;
    case 'even': return st.num % 2 === 0;
    case 'odd': return st.num % 2 === 1;
    case 'gt': return st.num > a.v;
    case 'lt': return st.num < a.v;
    default: return false;
  }
}

export function isSafe(rule, st) {
  if (rule.frog && st.frog) return true;
  return testAtom(rule.base, st) && !(rule.excl && testAtom(rule.excl, st));
}

function numberAtom(rng) {
  const k = rng.pick(['even', 'odd', 'gt', 'lt']);
  if (k === 'gt') return { k, v: rng.int(3, 5) };
  if (k === 'lt') return { k, v: rng.int(5, 7) };
  return { k };
}

function generate(rng, level) {
  const cols = [4, 5, 5][level];
  const rows = [5, 5, 6][level];
  for (;;) {
    const base = rng.chance(0.5) ? { k: 'color', v: rng.pick(COLORS) } : numberAtom(rng);
    let excl = null;
    if (level >= 1) excl = base.k === 'color' ? numberAtom(rng) : { k: 'color', v: rng.pick(COLORS) };
    const rule = { base, excl, frog: level === 2 };

    // A path from the bottom row to the top row (up, left, right moves).
    let x = rng.int(0, cols - 1);
    let y = rows - 1;
    const path = [[x, y]];
    const onPath = (px, py) => path.some(([a, b]) => a === px && b === py);
    let side = 0;
    while (y > 0 && path.length < cols * rows) {
      const opts = [];
      if (side < 2) {
        if (x > 0 && !onPath(x - 1, y)) opts.push([-1, 0]);
        if (x < cols - 1 && !onPath(x + 1, y)) opts.push([1, 0]);
      }
      opts.push([0, -1], [0, -1]);
      const [dx, dy] = rng.pick(opts);
      side = dy ? 0 : side + 1;
      x += dx;
      y += dy;
      path.push([x, y]);
    }

    const stones = [];
    let frogs = 0;
    for (let yy = 0; yy < rows; yy++) {
      for (let xx = 0; xx < cols; xx++) {
        const want = onPath(xx, yy);
        let st;
        // On the frog level, a few path stones are only safe thanks to a frog.
        if (want && rule.frog && frogs < 2 && rng.chance(0.3)) {
          do st = { color: rng.pick(COLORS), num: rng.int(1, 9), frog: true };
          while (isSafe({ ...rule, frog: false }, st));
          frogs++;
        } else {
          do st = { color: rng.pick(COLORS), num: rng.int(1, 9), frog: false };
          while (isSafe(rule, st) !== want);
        }
        stones.push(st);
      }
    }
    if (rule.frog && frogs === 0) continue;
    return { cols, rows, rule, stones, path };
  }
}

const answer = (d) => d.path;

/** Simulates hops; true once the top row is reached on safe stones. */
function check(d, hops) {
  let cur = null;
  for (const [x, y] of hops) {
    if (cur && Math.abs(cur[0] - x) + Math.abs(cur[1] - y) !== 1) continue;
    if (!cur && y !== d.rows - 1) continue;
    if (!isSafe(d.rule, d.stones[y * d.cols + x])) {
      cur = null;
      continue;
    }
    cur = [x, y];
    if (y === 0) return true;
  }
  return false;
}

export default {
  id: 'stones',
  name: 'Stepping stones',
  flavor: [
    { en: ['The Lily Pond', 'A pond full of lilies, and stepping stones that don\'t all look trustworthy.'],
      fr: ['La Mare aux nénuphars', 'Une mare pleine de nénuphars, et des pierres de gué qui n\'inspirent pas toutes confiance.'] },
    { en: ['The Flooded Cellar', 'The cellar is flooded. Some bricks still stick out of the water.'],
      fr: ['La Cave inondée', 'La cave est inondée. Quelques briques dépassent encore de l\'eau.'] },
    { en: ['The Stream', 'A babbling stream cuts the garden in two. The gate is on the far side.'],
      fr: ['Le Ruisseau', 'Un ruisseau qui gazouille coupe le jardin en deux. Le portail est de l\'autre côté.'] },
  ],
  generate,
  answer,
  check,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,
  _isSafe: isSafe,

  renderSolver(d, ctx) {
    const L = tr(T);
    let cur = null;
    let done = false;
    const cells = [];
    const frog = s('text', { class: 'hopper', 'text-anchor': 'middle' }, '🏮');
    const C = 20;
    const svg = s('svg', { viewBox: `0 -14 ${d.cols * C} ${d.rows * C + 28}`, class: 'pond' },
      s('rect', { x: 0, y: -14, width: d.cols * C, height: 14, class: 'bank' }),
      s('text', { x: d.cols * C / 2, y: -4, class: 'bank-label', 'text-anchor': 'middle' }, L.farBank),
      s('rect', { x: 0, y: 0, width: d.cols * C, height: d.rows * C, class: 'water' }),
      s('rect', { x: 0, y: d.rows * C, width: d.cols * C, height: 14, class: 'bank' }),
      s('text', { x: d.cols * C / 2, y: d.rows * C + 10, class: 'bank-label', 'text-anchor': 'middle' }, L.bank));
    d.stones.forEach((st, i) => {
      const x = i % d.cols;
      const y = Math.floor(i / d.cols);
      const g = s('g', { class: 'stone', transform: `translate(${x * C + C / 2} ${y * C + C / 2})` },
        s('ellipse', { rx: 8.6, ry: 7.8, fill: PALETTE[st.color], class: 'stone-body' }),
        s('text', { y: 3.2, class: 'stone-num', 'text-anchor': 'middle' }, String(st.num)),
        st.frog && s('text', { x: 6, y: -3, class: 'stone-frog', 'text-anchor': 'middle' }, '🐸'));
      g.addEventListener('click', () => hop(x, y, g));
      cells.push(g);
      svg.append(g);
    });
    svg.append(frog);
    const placeHopper = () => {
      if (!cur) {
        frog.setAttribute('x', d.cols * C / 2);
        frog.setAttribute('y', d.rows * C + 26);
        frog.style.opacity = '0';
      } else {
        frog.setAttribute('x', cur[0] * C + C / 2);
        frog.setAttribute('y', cur[1] * C + C / 2 + 2);
        frog.style.opacity = '1';
      }
    };
    placeHopper();

    function hop(x, y, g) {
      if (done) return;
      audio.unlock();
      if (!cur && y !== d.rows - 1) {
        ctx.toast(L.start);
        return;
      }
      if (cur && Math.abs(cur[0] - x) + Math.abs(cur[1] - y) !== 1) {
        ctx.toast(L.far);
        return;
      }
      if (!isSafe(d.rule, d.stones[y * d.cols + x])) {
        audio.fail();
        ctx.mistake();
        g.classList.remove('sink');
        void g.getBoundingClientRect();
        g.classList.add('sink');
        cur = null;
        cells.forEach((c) => c.classList.remove('visited'));
        ctx.toast(L.splash);
        placeHopper();
        return;
      }
      audio.click();
      cur = [x, y];
      g.classList.add('visited');
      placeHopper();
      if (y === 0) {
        done = true;
        setTimeout(() => ctx.solve(), 400);
      }
    }
    return h('div', { class: 'puzzle stones' }, svg);
  },

  renderGuide(d) {
    const L = tr(T);
    const r = d.rule;
    return note(
      h('h3', {}, L.rules),
      h('ul', { class: 'clues' },
        h('li', {}, L.base(L.atom[r.base.k](r.base))),
        r.excl && h('li', {}, L.excl(L.atom[r.excl.k](r.excl))),
        r.frog && h('li', {}, L.frog)),
      h('p', { class: 'small' }, L.note),
    );
  },
};
