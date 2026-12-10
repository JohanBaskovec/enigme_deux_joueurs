// Folded paper: a sheet was folded in half one or more times, then holes were
// punched through every layer. The solver holds the folded paper (and sees
// the holes); the guide knows how it was folded. Together they work out
// where the holes are once it is unfolded, and the solver punches them.
import { h, s, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { range } from '../rng.js';

const T = {
  en: {
    solver: (f) => `Your partner knows how this paper was folded (${f === 1 ? 'one fold' : `${f} folds`}) before the holes were punched through it. Work out where every hole will be once it is unfolded, and punch them in the full sheet.`,
    guide: 'Your partner has a folded paper with holes punched through it. You know how it was folded. Work out together where the holes will be once it is unfolded.',
    folded: 'The folded paper (the same way up as the sheet)',
    sheet: 'The full sheet: tap a square to punch it',
    go: 'Unfold',
    clear: 'Clear',
    count: (k) => `Not quite. Unfolded, the sheet has ${k} holes.`,
    wrong: 'The holes don\'t line up. Look again.',
    how: 'How it was folded',
    fold: {
      L: 'Fold the left half over onto the right half.',
      R: 'Fold the right half over onto the left half.',
      T: 'Fold the top half down onto the bottom half.',
      B: 'Fold the bottom half up onto the top half.',
    },
    end: 'Holes were then punched through every layer. The folded paper ended up here on the sheet:',
    note: (n) => `The sheet is ${n} × ${n} squares. Your partner sees the holes, not the folds.`,
  },
  fr: {
    solver: (f) => `Ton partenaire sait comment ce papier a été plié (${f === 1 ? 'un pli' : `${f} plis`}) avant d'être percé. Trouvez où seront tous les trous une fois la feuille dépliée, et perce-les sur la feuille entière.`,
    guide: 'Ton partenaire a un papier plié, percé de trous. Toi, tu sais comment il a été plié. Trouvez ensemble où seront les trous une fois la feuille dépliée.',
    folded: 'Le papier plié (dans le même sens que la feuille)',
    sheet: 'La feuille entière : touche une case pour la percer',
    go: 'Déplier',
    clear: 'Effacer',
    count: (k) => `Pas tout à fait. Dépliée, la feuille a ${k} trous.`,
    wrong: 'Les trous ne correspondent pas. Regardez encore.',
    how: 'Comment il a été plié',
    fold: {
      L: 'Replie la moitié gauche sur la moitié droite.',
      R: 'Replie la moitié droite sur la moitié gauche.',
      T: 'Replie la moitié du haut sur la moitié du bas.',
      B: 'Replie la moitié du bas sur la moitié du haut.',
    },
    end: 'Ensuite, on a percé des trous à travers toutes les épaisseurs. Le papier plié a fini ici sur la feuille :',
    note: (n) => `La feuille fait ${n} × ${n} cases. Ton partenaire voit les trous, pas les plis.`,
  },
};

const ROWS = 'ABCDEFGH';

/** The paper rectangle after a fold. `from` is the half that flips over. */
function applyFold(r, from) {
  if (from === 'L') return { x: r.x + r.w / 2, y: r.y, w: r.w / 2, h: r.h };
  if (from === 'R') return { x: r.x, y: r.y, w: r.w / 2, h: r.h };
  if (from === 'T') return { x: r.x, y: r.y + r.h / 2, w: r.w, h: r.h / 2 };
  return { x: r.x, y: r.y, w: r.w, h: r.h / 2 };
}

function generate(rng, level) {
  const n = [6, 6, 8][level];
  const count = [1, 2, 3][level];
  const k = [3, 3, 2][level];
  // Alternate vertical and horizontal folds, starting either way.
  let vertical = rng.chance(0.5);
  const folds = [];
  const rects = [{ x: 0, y: 0, w: n, h: n }];
  for (let i = 0; i < count; i++) {
    const from = vertical ? rng.pick(['L', 'R']) : rng.pick(['T', 'B']);
    folds.push(from);
    rects.push(applyFold(rects[rects.length - 1], from));
    vertical = !vertical;
  }
  const piece = rects[rects.length - 1];
  const punched = rng.sample(range(piece.w * piece.h), k)
    .map((i) => [piece.x + (i % piece.w), piece.y + Math.floor(i / piece.w)]);

  // Unfold: mirror every hole across each fold line, last fold first.
  let holes = punched;
  for (let i = count - 1; i >= 0; i--) {
    const r = rects[i];
    const vert = folds[i] === 'L' || folds[i] === 'R';
    holes = holes.concat(holes.map(([x, y]) => (vert ? [2 * r.x + r.w - 1 - x, y] : [x, 2 * r.y + r.h - 1 - y])));
  }
  const sheet = holes.map(([x, y]) => y * n + x).sort((a, b) => a - b);
  return { n, folds, piece, punched, sheet };
}

const answer = (d) => d.sheet;
const check = (d, sel) => sel.length === d.sheet.length && [...sel].sort((a, b) => a - b).every((v, i) => v === d.sheet[i]);

/** One step of the folding diagram, drawn on the whole sheet's frame. */
function foldDiagram(n, r, from) {
  const vert = from === 'L' || from === 'R';
  const flap = vert
    ? { x: from === 'L' ? r.x : r.x + r.w / 2, y: r.y, w: r.w / 2, h: r.h }
    : { x: r.x, y: from === 'T' ? r.y : r.y + r.h / 2, w: r.w, h: r.h / 2 };
  const stay = applyFold(r, from);
  const fc = [flap.x + flap.w / 2, flap.y + flap.h / 2];
  const sc = [stay.x + stay.w / 2, stay.y + stay.h / 2];
  // Curved arrow from the flap to the half it lands on.
  const ctrl = vert ? [(fc[0] + sc[0]) / 2, r.y + r.h * 0.12] : [r.x + r.w * 0.12, (fc[1] + sc[1]) / 2];
  const end = sc;
  const dx = end[0] - ctrl[0];
  const dy = end[1] - ctrl[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const a = 0.55;
  const head = `${end[0]},${end[1]} ${end[0] - a * ux - a * 0.6 * uy},${end[1] - a * uy + a * 0.6 * ux} ${end[0] - a * ux + a * 0.6 * uy},${end[1] - a * uy - a * 0.6 * ux}`;
  const line = vert
    ? s('line', { x1: r.x + r.w / 2, y1: r.y, x2: r.x + r.w / 2, y2: r.y + r.h, class: 'fold-line' })
    : s('line', { x1: r.x, y1: r.y + r.h / 2, x2: r.x + r.w, y2: r.y + r.h / 2, class: 'fold-line' });
  return s('svg', { viewBox: `-0.5 -0.5 ${n + 1} ${n + 1}`, class: 'fold-diagram' },
    s('rect', { x: 0, y: 0, width: n, height: n, class: 'fold-ghost' }),
    s('rect', { x: stay.x, y: stay.y, width: stay.w, height: stay.h, class: 'fold-paper' }),
    s('rect', { x: flap.x, y: flap.y, width: flap.w, height: flap.h, class: 'fold-paper fold-flap' }),
    line,
    s('path', { d: `M${fc[0]} ${fc[1]} Q${ctrl[0]} ${ctrl[1]} ${end[0]} ${end[1]}`, class: 'fold-arrow' }),
    s('polygon', { points: head, class: 'fold-head' }));
}

function pieceDiagram(n, p) {
  return s('svg', { viewBox: `-0.5 -0.5 ${n + 1} ${n + 1}`, class: 'fold-diagram' },
    s('rect', { x: 0, y: 0, width: n, height: n, class: 'fold-ghost' }),
    s('rect', { x: p.x, y: p.y, width: p.w, height: p.h, class: 'fold-paper fold-final' }));
}

export default {
  id: 'folding',
  name: 'Folded paper',
  flavor: [
    { en: ['The Paper Workshop', 'Scraps of paper everywhere, and a hole punch chained to the desk.'],
      fr: ['L\'Atelier du papier', 'Des chutes de papier partout, et une perforatrice enchaînée au bureau.'] },
    { en: ['The Nursery', 'Paper snowflakes hang from the ceiling. One of them is the key.'],
      fr: ['La Chambre d\'enfant', 'Des flocons de papier pendent du plafond. L\'un d\'eux est la clé.'] },
    { en: ['The Post Room', 'A folded letter, pierced right through. The lock wants to see it unfolded.'],
      fr: ['La Salle du courrier', 'Une lettre pliée, percée de part en part. La serrure veut la voir dépliée.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Holes at ${d.sheet.map((i) => `${ROWS[Math.floor(i / d.n)]}${(i % d.n) + 1}`).join(' ')}`,
  check,
  solverHint: (d) => tr(T).solver(d.folds.length),
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    const L = tr(T);
    const p = d.piece;
    const holeSet = new Set(d.punched.map(([x, y]) => `${x - p.x},${y - p.y}`));
    const folded = h('div', { class: 'folded-paper', style: { '--w': p.w, '--h': p.h } },
      range(p.w * p.h).map((i) => h('span', { class: holeSet.has(`${i % p.w},${Math.floor(i / p.w)}`) ? 'hole' : '' })));

    const selected = new Set();
    const cells = range(d.n * d.n).map((i) => {
      const c = h('button', { class: 'sheet-cell', 'aria-label': `${ROWS[Math.floor(i / d.n)]}${(i % d.n) + 1}` });
      c.addEventListener('click', () => {
        audio.unlock();
        audio.click();
        if (selected.has(i)) selected.delete(i);
        else selected.add(i);
        c.classList.toggle('hole', selected.has(i));
      });
      return c;
    });
    const sheet = h('div', { class: 'sheet-grid', style: { '--n': d.n } },
      h('span', {}),
      range(d.n).map((c) => h('span', { class: 'sheet-label' }, String(c + 1))),
      range(d.n).map((r) => [h('span', { class: 'sheet-label' }, ROWS[r]), cells.slice(r * d.n, (r + 1) * d.n)]).flat(2));
    const clear = () => {
      selected.clear();
      cells.forEach((c) => c.classList.remove('hole'));
    };
    const go = h('button', {
      class: 'btn primary',
      onclick: () => {
        if (check(d, [...selected])) {
          ctx.solve();
          return;
        }
        audio.fail();
        ctx.mistake();
        shake(sheet);
        ctx.toast(selected.size === d.sheet.length ? L.wrong : L.count(d.sheet.length));
        cooldown(go, 3);
      },
    }, L.go);
    return h('div', { class: 'puzzle folding' },
      h('p', { class: 'small center' }, L.folded), folded,
      h('p', { class: 'small center' }, L.sheet), sheet,
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: clear }, L.clear), go));
  },

  renderGuide(d) {
    const L = tr(T);
    let r = { x: 0, y: 0, w: d.n, h: d.n };
    const steps = d.folds.map((from, i) => {
      const el = h('li', { class: 'fold-step' }, foldDiagram(d.n, r, from), h('span', {}, `${i + 1}. ${L.fold[from]}`));
      r = applyFold(r, from);
      return el;
    });
    return note(
      h('h3', {}, L.how),
      h('ol', { class: 'fold-steps' }, steps,
        h('li', { class: 'fold-step' }, pieceDiagram(d.n, d.piece), h('span', {}, L.end))),
      h('p', { class: 'small' }, L.note(d.n)),
    );
  },
};
