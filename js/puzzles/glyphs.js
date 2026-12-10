// Glyph door: the solver sees procedurally drawn glyphs above a keypad; the
// guide holds a table translating glyphs to digits.
import { h, s } from '../ui.js';
import { keypad, note } from '../widgets.js';
import { range } from '../rng.js';
import { tr } from '../i18n.js';

const T = {
  en: {
    solver: (n) => `Symbols are carved above a keypad. Describe each one to your partner (they know which digit it stands for), then type the ${n} digits from left to right.`,
    guide: 'You found a translation table. Listen to your partner describe their symbols and tell them the matching digits.',
    wrong: 'The lock clunks, but holds.',
    table: 'Translation table',
  },
  fr: {
    solver: (n) => `Des symboles sont gravés au-dessus d\'un clavier. Décris-les un par un à ton partenaire (il sait quel chiffre chacun représente), puis tape les ${n} chiffres de gauche à droite.`,
    guide: 'Tu as trouvé une table de traduction. Écoute ton partenaire décrire ses symboles et donne-lui les chiffres correspondants.',
    wrong: 'La serrure claque, mais tient bon.',
    table: 'Table de traduction',
  },
};

// 3x3 dot grid, neighbours including diagonals.
const NEIGHBORS = range(9).map((i) => {
  const x = i % 3;
  const y = Math.floor(i / 3);
  const out = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < 3 && ny >= 0 && ny < 3) out.push(ny * 3 + nx);
    }
  }
  return out;
});

/** A glyph is one continuous stroke on the 3x3 grid, plus an optional dot. */
function makeGlyph(rng) {
  for (;;) {
    const segs = rng.int(3, 5);
    const path = [rng.int(0, 8)];
    while (path.length <= segs) {
      const opts = NEIGHBORS[path[path.length - 1]].filter((p) => !path.includes(p));
      if (!opts.length) break;
      path.push(rng.pick(opts));
    }
    if (path.length < 4) continue;
    const free = range(9).filter((p) => !path.includes(p));
    const dot = free.length && rng.chance(0.35) ? rng.pick(free) : null;
    return { path, dot };
  }
}

function features(g) {
  const set = new Set();
  for (let i = 0; i < g.path.length - 1; i++) {
    const a = Math.min(g.path[i], g.path[i + 1]);
    const b = Math.max(g.path[i], g.path[i + 1]);
    set.add(`${a}-${b}`);
  }
  if (g.dot != null) set.add(`d${g.dot}`);
  return set;
}

export function glyphDistance(g1, g2) {
  const a = features(g1);
  const b = features(g2);
  let d = 0;
  for (const x of a) if (!b.has(x)) d++;
  for (const x of b) if (!a.has(x)) d++;
  return d;
}

function generate(rng, level) {
  const glyphs = [];
  while (glyphs.length < 10) {
    const g = makeGlyph(rng);
    if (glyphs.every((o) => glyphDistance(g, o) >= 3)) glyphs.push(g);
  }
  const digits = rng.shuffle(range(10)); // glyph i stands for digits[i]
  const code = rng.sample(range(10), [3, 4, 5][level]); // glyph indices, left to right
  const tableOrder = level < 2
    ? range(10).sort((a, b) => digits[a] - digits[b])
    : rng.shuffle(range(10));
  return { glyphs, digits, code, tableOrder };
}

const answer = (d) => d.code.map((i) => d.digits[i]).join('');
const check = (d, value) => value === answer(d);

function glyphSvg(g, size = 56) {
  const pt = (i) => [20 + (i % 3) * 30, 20 + Math.floor(i / 3) * 30];
  return s('svg', { viewBox: '0 0 100 100', width: size, height: size, class: 'glyph' },
    s('polyline', {
      points: g.path.map((i) => pt(i).join(',')).join(' '),
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 9,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
    g.dot != null && s('circle', { cx: pt(g.dot)[0], cy: pt(g.dot)[1], r: 7.5, fill: 'currentColor' }));
}

export default {
  id: 'glyphs',
  name: 'Glyph door',
  flavor: [
    { en: ['The Carved Door', 'An oak door, covered in strange carvings. A brass keypad waits beneath them.'],
      fr: ['La Porte sculptée', 'Une porte en chêne couverte d\'étranges gravures. Un clavier en laiton attend juste en dessous.'] },
    { en: ['The Old Archive', 'Dusty shelves, and a safe engraved with symbols nobody has read in a century.'],
      fr: ['Les Vieilles Archives', 'Des étagères poussiéreuses, et un coffre gravé de symboles que personne n\'a lus depuis un siècle.'] },
    { en: ['The Scriptorium', 'Ink pots, quills, and a locked cabinet with odd letters scratched into its lid.'],
      fr: ['Le Scriptorium', 'Des encriers, des plumes, et une armoire verrouillée aux lettres bizarres gravées sur le couvercle.'] },
  ],
  generate,
  answer,
  check,
  solverHint: (d) => tr(T).solver(d.code.length),
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    return h('div', { class: 'puzzle glyphs' },
      h('div', { class: 'plate glyph-plate' }, d.code.map((i) => glyphSvg(d.glyphs[i], 62))),
      keypad({
        length: d.code.length,
        onSubmit: (v) => {
          if (check(d, v)) {
            ctx.solve();
            return true;
          }
          ctx.mistake();
          ctx.toast(tr(T).wrong);
          return false;
        },
      }));
  },

  renderGuide(d) {
    return note(
      h('h3', {}, tr(T).table),
      h('div', { class: 'glyph-table' },
        d.tableOrder.map((i) => h('div', { class: 'glyph-cell' },
          glyphSvg(d.glyphs[i], 52),
          h('span', { class: 'glyph-digit' }, String(d.digits[i]))))),
    );
  },
};
