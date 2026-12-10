// The bookshelf: the solver has books in the wrong order and can swap them;
// the guide has the librarian's rules. The rules name books by color or by
// the symbol on their spine, and together they allow exactly one order.
import { h, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import { shapeSvg, PALETTE } from '../art.js';
import * as audio from '../audio.js';
import { tr, lang, colorName, shapeName, shapeGender } from '../i18n.js';
import { range } from '../rng.js';

const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'];
const SYMBOLS = ['star', 'moon', 'heart', 'diamond', 'circle', 'triangle'];

const capFirst = (str) => str.charAt(0).toUpperCase() + str.slice(1);

const T = {
  en: {
    byColor: (c) => `the ${colorName(c)} book`,
    bySymbol: (sym) => `the book with the ${shapeName(sym)}`,
    // Name used after "of"/"de": unchanged in English.
    de: (name) => name,
    endL: (a) => `${a} is at the far left.`,
    endR: (a) => `${a} is at the far right.`,
    leftOf: (a, b) => `${a} is directly to the left of ${b}.`,
    before: (a, b) => `${a} is somewhere to the left of ${b}.`,
    adj: (a, b) => `${a} is next to ${b}.`,
    notAdj: (a, b) => `${a} is not next to ${b}.`,
    between: (b, a, c) => `${b} is somewhere between ${a} and ${c}.`,
    solver: 'Your partner has the librarian\'s rules for this shelf. Tap two books to swap them until the order is right, then close the bookcase.',
    guide: 'You have the librarian\'s rules. Your partner can see the books (their colors and the symbols on their spines) and can swap them. Work out the order together.',
    tap: 'Tap a book, then another, to swap them.',
    go: 'Close the bookcase',
    wrong: 'The bookcase doesn\'t budge. The order isn\'t right yet.',
    rules: 'The librarian\'s rules',
  },
  fr: {
    byColor: (c) => `le livre ${colorName(c, 'm')}`,
    bySymbol: (sym) => `le livre marqué d'${shapeGender(sym) === 'f' ? 'une' : 'un'} ${shapeName(sym)}`,
    // "de le livre…" → "du livre…"
    de: (name) => name.replace(/^le /, 'du '),
    endL: (a) => `${a} est tout à gauche.`,
    endR: (a) => `${a} est tout à droite.`,
    leftOf: (a, b) => `${a} est juste à gauche ${b}.`,
    before: (a, b) => `${a} est quelque part à gauche ${b}.`,
    adj: (a, b) => `${a} est à côté ${b}.`,
    notAdj: (a, b) => `${a} n'est pas à côté ${b}.`,
    between: (b, a, c) => `${b} est quelque part entre ${a} et ${c}.`,
    solver: 'Ton partenaire a les règles du bibliothécaire pour cette étagère. Touche deux livres pour les échanger jusqu\'à ce que l\'ordre soit bon, puis referme la bibliothèque.',
    guide: 'Tu as les règles du bibliothécaire. Ton partenaire voit les livres (leurs couleurs et les symboles sur leur dos) et peut les échanger. Trouvez l\'ordre ensemble.',
    tap: 'Touche un livre, puis un autre, pour les échanger.',
    go: 'Refermer la bibliothèque',
    wrong: 'La bibliothèque ne bouge pas. L\'ordre n\'est pas encore bon.',
    rules: 'Les règles du bibliothécaire',
  },
};

function permutations(arr) {
  if (arr.length <= 1) return [arr];
  return arr.flatMap((x, i) => permutations([...arr.slice(0, i), ...arr.slice(i + 1)]).map((p) => [x, ...p]));
}

/** order[position] = book; pos[book] = position */
function evalClue(c, pos, n) {
  const p = (r) => pos[r.b];
  switch (c.k) {
    case 'endL': return p(c.a) === 0;
    case 'endR': return p(c.a) === n - 1;
    case 'leftOf': return p(c.a) + 1 === p(c.b);
    case 'before': return p(c.a) < p(c.b);
    case 'adj': return Math.abs(p(c.a) - p(c.b)) === 1;
    case 'notAdj': return Math.abs(p(c.a) - p(c.b)) !== 1;
    case 'between': return (p(c.a) < p(c.b) && p(c.b) < p(c.c)) || (p(c.c) < p(c.b) && p(c.b) < p(c.a));
    default: return false;
  }
}

const posOf = (order) => {
  const pos = [];
  order.forEach((b, i) => { pos[b] = i; });
  return pos;
};

function generate(rng, level) {
  const n = [4, 5, 6][level];
  const books = rng.sample(range(6), n).map((i, b) => ({ color: COLORS[i], symbol: null, b }));
  const syms = rng.sample(SYMBOLS, n);
  books.forEach((bk, i) => { bk.symbol = syms[i]; });
  const perms = permutations(range(n)).map(posOf);
  const maxClues = [4, 6, 7][level];
  for (;;) {
    const order = rng.shuffle(range(n));
    const pos = posOf(order);
    const ref = (b) => ({ b, by: rng.chance(0.5) ? 'color' : 'symbol' });
    // All true clues.
    const pool = [];
    for (let a = 0; a < n; a++) {
      if (pos[a] === 0) pool.push({ k: 'endL', a: ref(a) });
      if (pos[a] === n - 1) pool.push({ k: 'endR', a: ref(a) });
      for (let b = 0; b < n; b++) {
        if (a === b) continue;
        const d = pos[b] - pos[a];
        if (d === 1) pool.push({ k: 'leftOf', a: ref(a), b: ref(b) });
        if (d > 1) pool.push({ k: 'before', a: ref(a), b: ref(b) });
        if (a < b && Math.abs(d) === 1) pool.push({ k: 'adj', a: ref(a), b: ref(b) });
        if (a < b && Math.abs(d) > 1) pool.push({ k: 'notAdj', a: ref(a), b: ref(b) });
        for (let c = a + 1; c < n; c++) {
          if (c === b) continue;
          if ((pos[a] < pos[b] && pos[b] < pos[c]) || (pos[c] < pos[b] && pos[b] < pos[a])) {
            pool.push({ k: 'between', a: ref(a), b: ref(b), c: ref(c) });
          }
        }
      }
    }
    let cand = perms;
    let chosen = [];
    for (const c of rng.shuffle(pool)) {
      const next = cand.filter((p) => evalClue(c, p, n));
      if (next.length === cand.length) continue;
      chosen.push(c);
      cand = next;
      if (cand.length === 1) break;
    }
    if (cand.length !== 1) continue;
    for (const c of rng.shuffle(chosen)) {
      const without = chosen.filter((x) => x !== c);
      if (perms.filter((p) => without.every((x) => evalClue(x, p, n))).length === 1) chosen = without;
    }
    if (chosen.length > maxClues) continue;
    let start;
    do start = rng.shuffle(range(n));
    while (start.some((b, i) => b === order[i]) && n > 3 && rng.chance(0.9));
    if (start.every((b, i) => b === order[i])) continue;
    return { books, order, start, clues: rng.shuffle(chosen) };
  }
}

const answer = (d) => d.order;
const check = (d, order) => order.every((b, i) => b === d.order[i]);

function bookName(d, r) {
  const L = tr(T);
  const bk = d.books[r.b];
  return r.by === 'color' ? L.byColor(bk.color) : L.bySymbol(bk.symbol);
}

function clueText(d, c) {
  const L = tr(T);
  const a = bookName(d, c.a);
  const b = c.b && bookName(d, c.b);
  switch (c.k) {
    case 'endL': return capFirst(L.endL(a));
    case 'endR': return capFirst(L.endR(a));
    case 'leftOf': return capFirst(L.leftOf(a, L.de(b)));
    case 'before': return capFirst(L.before(a, L.de(b)));
    case 'adj': return capFirst(L.adj(a, L.de(b)));
    case 'notAdj': return capFirst(L.notAdj(a, L.de(b)));
    default: return capFirst(L.between(b, a, bookName(d, c.c)));
  }
}

export default {
  id: 'shelf',
  name: 'The bookshelf',
  flavor: [
    { en: ['The Reading Nook', 'A cozy armchair and a small bookcase that seems to be hiding something.'],
      fr: ['Le Coin lecture', 'Un fauteuil douillet et une petite bibliothèque qui semble cacher quelque chose.'] },
    { en: ['The Librarian\'s Office', 'The librarian left strict instructions. Very strict. Underlined twice.'],
      fr: ['Le Bureau du bibliothécaire', 'Le bibliothécaire a laissé des consignes strictes. Très strictes. Soulignées deux fois.'] },
    { en: ['The Secret Passage', 'Everyone knows the trick: put the right books in the right order…'],
      fr: ['Le Passage secret', 'Tout le monde connaît le truc : les bons livres dans le bon ordre…'] },
  ],
  generate,
  answer,
  answerText: (d) => `Left to right: ${d.order.map((b) => { const { color, symbol } = d.books[b]; return lang() === 'fr' ? `${shapeName(symbol)} ${colorName(color, shapeGender(symbol))}` : `${colorName(color)} ${shapeName(symbol)}`; }).join(', ')}`,
  check,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,
  _clueText: clueText,
  _evalClue: evalClue,

  renderSolver(d, ctx) {
    const L = tr(T);
    const order = d.start.slice();
    let picked = null;
    const shelf = h('div', { class: 'shelf' });
    const draw = () => {
      shelf.replaceChildren(...order.map((b, i) => {
        const bk = d.books[b];
        const el = h('button', {
          class: `book${picked === i ? ' picked' : ''}`,
          style: { '--book': PALETTE[bk.color], '--h': `${78 + ((b * 37) % 22)}%` },
          'aria-label': `${colorName(bk.color)} ${shapeName(bk.symbol)}`,
        }, h('span', { class: 'book-band' }), shapeSvg(bk.symbol, 'white', { size: 24 }), h('span', { class: 'book-band' }));
        el.addEventListener('click', () => {
          audio.unlock();
          audio.click();
          if (picked === null) picked = i;
          else {
            [order[picked], order[i]] = [order[i], order[picked]];
            picked = null;
          }
          draw();
        });
        return el;
      }));
    };
    draw();
    const go = h('button', {
      class: 'btn primary',
      onclick: () => {
        if (check(d, order)) {
          ctx.solve();
          return;
        }
        audio.fail();
        ctx.mistake();
        shake(shelf);
        ctx.toast(L.wrong);
        cooldown(go, 3);
      },
    }, L.go);
    return h('div', { class: 'puzzle shelf-p' }, h('div', { class: 'bookcase' }, shelf), h('p', { class: 'small center' }, L.tap), go);
  },

  renderGuide(d) {
    return note(h('h3', {}, tr(T).rules), h('ul', { class: 'clues' }, d.clues.map((c) => h('li', {}, clueText(d, c)))));
  },
};
