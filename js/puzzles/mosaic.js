// The mosaic: a picture sudoku. Each shape appears once in every row, column
// and box. The given tiles are split between the two phones: neither half is
// enough on its own, together they lead to exactly one mosaic.
import { h, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import { shapeSvg } from '../art.js';
import * as audio from '../audio.js';
import { tr, colorName, shapeName, lang } from '../i18n.js';
import { range } from '../rng.js';

const T = {
  en: {
    solver: () => `Finish the mosaic: each shape appears once in every row, every column and every bold box. You have some of the tiles; your partner has the others. Tap a square to change its tile.`,
    guide: () => `You see some of the mosaic's tiles; your partner sees others and fills in the rest. Each shape appears once in every row, every column and every bold box. Together you have just enough.`,
    go: 'Set the mosaic',
    empty: 'Fill every square first.',
    clash: 'Two identical shapes share a row, a column or a box.',
    wrong: 'The mosaic holds together, but it isn\'t the right one. Check your partner\'s tiles.',
    yours: 'Your tiles',
    note: 'Squares are named by row letter and column number, like B3.',
  },
  fr: {
    solver: () => `Termine la mosaïque : chaque forme apparaît une fois dans chaque ligne, chaque colonne et chaque bloc épais. Tu as une partie des carreaux ; ton partenaire a les autres. Touche une case pour changer son carreau.`,
    guide: () => `Tu vois une partie des carreaux de la mosaïque ; ton partenaire en voit d'autres et complète le reste. Chaque forme apparaît une fois dans chaque ligne, chaque colonne et chaque bloc épais. À vous deux, vous avez juste ce qu'il faut.`,
    go: 'Poser la mosaïque',
    empty: 'Remplis d\'abord toutes les cases.',
    clash: 'Deux formes identiques sont dans la même ligne, colonne ou bloc.',
    wrong: 'La mosaïque tient, mais ce n\'est pas la bonne. Vérifiez les carreaux de ton partenaire.',
    yours: 'Tes carreaux',
    note: 'Les cases se nomment par la lettre de la ligne et le numéro de la colonne, comme B3.',
  },
};

const SYMS = [['circle', 'blue'], ['triangle', 'green'], ['star', 'yellow'], ['heart', 'pink'], ['square', 'orange'], ['moon', 'purple']];
const ROWS = 'ABCDEF';
const boxOf = (n) => (n === 4 ? [2, 2] : [2, 3]); // box height, width

function peers(n) {
  const [bh, bw] = boxOf(n);
  return range(n * n).map((i) => {
    const r = Math.floor(i / n);
    const c = i % n;
    return range(n * n).filter((j) => {
      if (j === i) return false;
      const r2 = Math.floor(j / n);
      const c2 = j % n;
      return r2 === r || c2 === c || (Math.floor(r2 / bh) === Math.floor(r / bh) && Math.floor(c2 / bw) === Math.floor(c / bw));
    });
  });
}

/** Number of solutions (up to `limit`) of a partial grid (-1 = empty). */
function countSolutions(grid, n, P, limit = 2) {
  const g = grid.slice();
  let count = 0;
  const rec = () => {
    let best = -1;
    let bestCands = null;
    for (let i = 0; i < n * n; i++) {
      if (g[i] >= 0) continue;
      const used = new Set(P[i].map((j) => g[j]));
      const cands = range(n).filter((v) => !used.has(v));
      if (!bestCands || cands.length < bestCands.length) {
        best = i;
        bestCands = cands;
        if (!cands.length) break;
      }
    }
    if (best < 0) {
      count++;
      return;
    }
    for (const v of bestCands) {
      g[best] = v;
      rec();
      g[best] = -1;
      if (count >= limit) return;
    }
  };
  rec();
  return count;
}

function fill(rng, n, P) {
  const g = Array(n * n).fill(-1);
  const rec = (i) => {
    if (i === n * n) return true;
    const used = new Set(P[i].map((j) => g[j]));
    for (const v of rng.shuffle(range(n))) {
      if (used.has(v)) continue;
      g[i] = v;
      if (rec(i + 1)) return true;
    }
    g[i] = -1;
    return false;
  };
  rec(0);
  return g;
}

function generate(rng, level) {
  const n = [4, 4, 6][level];
  const floor = [8, 4, 10][level];
  const P = peers(n);
  const solution = fill(rng, n, P);
  // Remove tiles while the mosaic stays unique.
  const grid = solution.slice();
  for (const i of rng.shuffle(range(n * n))) {
    if (grid.filter((v) => v >= 0).length <= floor) break;
    const keep = grid[i];
    grid[i] = -1;
    if (countSolutions(grid, n, P) !== 1) grid[i] = keep;
  }
  const givens = range(n * n).filter((i) => grid[i] >= 0);
  // Split the tiles: neither phone can finish alone.
  let mine = [];
  let theirs = [];
  for (let tries = 0; tries < 50; tries++) {
    const sh = rng.shuffle(givens);
    mine = sh.slice(0, Math.ceil(sh.length / 2)).sort((a, b) => a - b);
    theirs = sh.slice(Math.ceil(sh.length / 2)).sort((a, b) => a - b);
    const only = (cells) => range(n * n).map((i) => (cells.includes(i) ? solution[i] : -1));
    if (countSolutions(only(mine), n, P) > 1 && countSolutions(only(theirs), n, P) > 1) break;
  }
  return { n, solution, mine, theirs };
}

export { countSolutions as _countSolutions, peers as _peers };

const answer = (d) => d.solution;
const check = (d, g) => g.length === d.solution.length && g.every((v, i) => v === d.solution[i]);

const tile = (v, size = 26) => shapeSvg(SYMS[v][0], SYMS[v][1], { size });

/** Grid with thin spacer tracks between boxes; cells are placed explicitly. */
function board(n, cells) {
  const [bh, bw] = boxOf(n);
  const tracks = (k, b) => range(k).map((i) => (i > 0 && i % b === 0 ? '5px 1fr' : '1fr')).join(' ');
  const col = (c) => 2 + c + Math.floor(c / bw);
  const row = (r) => 2 + r + Math.floor(r / bh);
  const at = (el, r, c) => {
    el.style.gridRow = String(r);
    el.style.gridColumn = String(c);
    return el;
  };
  return h('div', { class: 'mosaic-grid', style: { gridTemplateColumns: `18px ${tracks(n, bw)}` } },
    range(n).map((c) => at(h('span', { class: 'sheet-label' }, String(c + 1)), 1, col(c))),
    range(n).map((r) => at(h('span', { class: 'sheet-label' }, ROWS[r]), row(r), 1)),
    cells.map((el, i) => at(el, row(Math.floor(i / n)), col(i % n))));
}

export default {
  id: 'mosaic',
  name: 'The mosaic',
  flavor: [
    { en: ['The Chapel', 'Half the floor mosaic has crumbled away. The door won\'t budge until it\'s whole again.'],
      fr: ['La Chapelle', 'La moitié de la mosaïque du sol s\'est effritée. La porte ne bougera pas tant qu\'elle n\'est pas complète.'] },
    { en: ['The Tiled Kitchen', 'Painted tiles above the stove, some missing. A box of loose ones sits on the counter.'],
      fr: ['La Cuisine carrelée', 'Des carreaux peints au-dessus du fourneau, dont certains manquent. Une boîte de carreaux traîne sur le comptoir.'] },
    { en: ['The Courtyard', 'A fountain ringed by a mosaic. Some tiles have been pried out and stacked nearby.'],
      fr: ['La Cour', 'Une fontaine entourée d\'une mosaïque. Des carreaux ont été arrachés et empilés à côté.'] },
  ],
  generate,
  answer,
  answerText: (d) => range(d.n).map((r) => `${ROWS[r]}: ${d.solution.slice(r * d.n, (r + 1) * d.n).map((v) => (lang() === 'fr' ? shapeName(SYMS[v][0]) : `${colorName(SYMS[v][1])} ${shapeName(SYMS[v][0])}`)).join(', ')}`).join(' · '),
  check,
  solverHint: () => tr(T).solver(),
  guideHint: () => tr(T).guide(),

  renderSolver(d, ctx) {
    const L = tr(T);
    const n = d.n;
    const g = range(n * n).map((i) => (d.mine.includes(i) ? d.solution[i] : -1));
    const cells = range(n * n).map((i) => {
      if (d.mine.includes(i)) return h('span', { class: 'mosaic-cell fixed' }, tile(g[i]));
      const b = h('button', { class: 'mosaic-cell', 'aria-label': `${ROWS[Math.floor(i / n)]}${(i % n) + 1}` });
      b.addEventListener('click', () => {
        audio.unlock();
        audio.click();
        g[i] = g[i] + 1 >= n ? -1 : g[i] + 1;
        b.replaceChildren(...(g[i] >= 0 ? [tile(g[i])] : []));
      });
      return b;
    });
    const grid = board(n, cells);
    const P = peers(n);
    const go = h('button', {
      class: 'btn primary',
      onclick: () => {
        if (check(d, g)) {
          ctx.solve();
          return;
        }
        audio.fail();
        shake(grid);
        if (g.includes(-1)) ctx.toast(L.empty);
        else if (g.some((v, i) => P[i].some((j) => g[j] === v))) ctx.toast(L.clash);
        else ctx.toast(L.wrong);
        cooldown(go, 3);
      },
    }, L.go);
    return h('div', { class: 'puzzle mosaic' }, grid, go);
  },

  renderGuide(d) {
    const L = tr(T);
    const n = d.n;
    const cells = range(n * n).map((i) => h('span', { class: `mosaic-cell${d.theirs.includes(i) ? ' fixed' : ''}` },
      d.theirs.includes(i) ? tile(d.solution[i]) : null));
    return note(h('h3', {}, L.yours), board(n, cells), h('p', { class: 'small' }, L.note));
  },
};
