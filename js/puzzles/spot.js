// Spot the difference: both players see nearly the same grid of shapes; a few
// cells differ. Compare out loud, then the solver marks the differences.
import { h, cap, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import { shapeSvg } from '../art.js';
import * as audio from '../audio.js';
import { range } from '../rng.js';
import { tr, colorName, shapeName, shapeGender } from '../i18n.js';

const T = {
  en: {
    solver: (n) => `Your partner sees almost the same pattern. ${n} squares are different. Compare row by row, mark them, then check.`,
    guide: (n) => `Your partner sees almost the same pattern. ${n} squares are different. Compare row by row; your partner marks them.`,
    count: (n) => `Mark exactly ${n} squares.`,
    wrong: 'Not quite. Keep comparing!',
    go: 'These are different!',
    yours: 'Your pattern',
  },
  fr: {
    solver: (n) => `Ton partenaire voit presque le même motif. ${n} cases sont différentes. Comparez ligne par ligne, marque-les, puis vérifie.`,
    guide: (n) => `Ton partenaire voit presque le même motif. ${n} cases sont différentes. Comparez ligne par ligne ; c'est ton partenaire qui les marque.`,
    count: (n) => `Marque exactement ${n} cases.`,
    wrong: 'Pas tout à fait. Continuez à comparer !',
    go: 'Ces cases sont différentes !',
    yours: 'Ton motif',
  },
};

const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'diamond'];
const COLORS = ['red', 'blue', 'green', 'yellow', 'purple'];

function generate(rng, level) {
  const [cols, rows] = [[4, 4], [4, 5], [5, 5]][level];
  const count = [2, 3, 4][level];
  const a = range(cols * rows).map(() => [rng.int(0, SHAPES.length - 1), rng.int(0, COLORS.length - 1)]);
  const b = a.map((c) => c.slice());
  const diffs = rng.sample(range(cols * rows), count).sort((x, y) => x - y);
  for (const i of diffs) {
    if (rng.chance(0.5)) b[i][0] = (b[i][0] + rng.int(1, SHAPES.length - 1)) % SHAPES.length;
    else b[i][1] = (b[i][1] + rng.int(1, COLORS.length - 1)) % COLORS.length;
  }
  return { cols, rows, a, b, diffs };
}

const answer = (d) => d.diffs;
const check = (d, marks) => marks.length === d.diffs.length && [...marks].sort((x, y) => x - y).every((v, i) => v === d.diffs[i]);

function gridEl(d, items, onTap) {
  const wrap = h('div', { class: 'spot-grid', style: { '--cols': d.cols } });
  wrap.append(h('span', { class: 'spot-label' }));
  range(d.cols).forEach((c) => wrap.append(h('span', { class: 'spot-label' }, String(c + 1))));
  range(d.rows).forEach((r) => {
    wrap.append(h('span', { class: 'spot-label' }, 'ABCDE'[r]));
    range(d.cols).forEach((c) => {
      const i = r * d.cols + c;
      const [sh, co] = items[i];
      const cell = h(onTap ? 'button' : 'div', { class: 'spot-cell', title: `${cap(shapeName(SHAPES[sh]))} ${colorName(COLORS[co], shapeGender(SHAPES[sh]))}` },
        shapeSvg(SHAPES[sh], COLORS[co], { size: 34 }));
      if (onTap) cell.addEventListener('click', () => onTap(i, cell));
      wrap.append(cell);
    });
  });
  return wrap;
}

export default {
  id: 'spot',
  name: 'Spot the difference',
  flavor: [
    { en: ['The Tile Hall', 'The floor tiles on both sides of the wall were meant to match. They don\'t, quite.'],
      fr: ['Le Hall carrelé', 'Le carrelage des deux côtés du mur devait être identique. Pas tout à fait.'] },
    { en: ['The Quilt Room', 'Two quilts, stitched by twins. Grandma swore they were identical.'],
      fr: ['La Pièce aux édredons', 'Deux édredons cousus par des jumelles. Grand-mère jurait qu\'ils étaient identiques.'] },
    { en: ['The Mosaic Bath', 'An old mosaic, and its "perfect copy" on the other side of the house.'],
      fr: ['Les Bains en mosaïque', 'Une vieille mosaïque, et sa « copie parfaite » de l\'autre côté de la maison.'] },
  ],
  generate,
  answer,
  check,
  solverHint: (d) => tr(T).solver(d.diffs.length),
  guideHint: (d) => tr(T).guide(d.diffs.length),

  renderSolver(d, ctx) {
    const marks = new Set();
    const cells = [];
    const grid = gridEl(d, d.a, (i, cell) => {
      audio.unlock();
      audio.click();
      if (marks.has(i)) marks.delete(i);
      else marks.add(i);
      cell.classList.toggle('marked', marks.has(i));
      cells[i] = cell;
    });
    const go = h('button', {
      class: 'btn primary',
      onclick: () => {
        if (check(d, [...marks])) {
          ctx.solve();
          return;
        }
        audio.fail();
        shake(grid);
        ctx.toast(marks.size !== d.diffs.length ? tr(T).count(d.diffs.length) : tr(T).wrong);
        cooldown(go, 2);
      },
    }, tr(T).go);
    return h('div', { class: 'puzzle spot' }, grid, go);
  },

  renderGuide(d) {
    return note(h('h3', {}, tr(T).yours), gridEl(d, d.b, null));
  },
};
