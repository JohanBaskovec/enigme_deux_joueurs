// Grid cipher: the guide sees a word written as colored-shape tiles; the
// solver holds the grid that maps (color row, shape column) to letters. Some
// of the grid's labels are worn off, so the pair must work out which is
// which: only one reading gives a real word.
import { h, cap, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import { shapeSvg } from '../art.js';
import * as audio from '../audio.js';
import { tr, colorName } from '../i18n.js';
import { range } from '../rng.js';

const ROWS = ['red', 'blue', 'green', 'yellow', 'purple'];
const COLS = ['circle', 'square', 'triangle', 'star', 'heart'];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXY'; // 25 letters, no Z

const WORDS_EN = [
  ['LAMP', 'MOON', 'FERN', 'LEAF', 'BOOK', 'DOOR', 'BELL', 'WIND', 'RAIN', 'STAR', 'SNOW', 'TREE', 'BIRD', 'FISH',
    'ROSE', 'GOLD', 'MINT', 'PEAR', 'KITE', 'NEST', 'SAIL', 'TIDE', 'WAVE', 'CAKE', 'HOME', 'SOUP', 'WOLF', 'OWLS'],
  ['HONEY', 'CLOUD', 'STONE', 'RIVER', 'MAPLE', 'OCEAN', 'TULIP', 'GRAPE', 'FROST', 'EMBER', 'BLOOM', 'CABIN',
    'LEMON', 'MELON', 'PIANO', 'ROBIN', 'SPOON', 'CHAIR', 'TOWER', 'CANDY', 'FLUTE', 'QUILT', 'TORCH', 'OTTER'],
  ['CANDLE', 'GARDEN', 'FOREST', 'VELVET', 'PILLOW', 'MEADOW', 'BUTTER', 'COPPER', 'WILLOW', 'KITTEN', 'CASTLE',
    'ORCHID', 'POCKET', 'SILVER', 'TEAPOT', 'PLANET', 'SUMMER', 'WINTER', 'AUTUMN', 'LANTERN', 'BLANKET', 'MUFFIN'],
];
// French words, written without accents (the grid has no accented letters
// and the answer check ignores accents).
const WORDS_FR = [
  ['LUNE', 'CHAT', 'LOUP', 'MIEL', 'NUIT', 'BOIS', 'VENT', 'PAIN', 'CIEL', 'LAIT', 'ROSE', 'CAFE', 'PONT', 'TOUR',
    'NOIX', 'OURS', 'CERF', 'LIRE', 'SOIE'],
  ['LAMPE', 'NEIGE', 'PLUIE', 'POMME', 'FLEUR', 'NUAGE', 'PERLE', 'PLUME', 'LIVRE', 'PORTE', 'SOUPE', 'TIGRE',
    'PIANO', 'BALLE', 'SAPIN', 'VOILE', 'TASSE', 'FORET', 'GIVRE', 'HIBOU', 'POIRE'],
  ['BOUGIE', 'JARDIN', 'MOULIN', 'CLOCHE', 'MIROIR', 'SOLEIL', 'RENARD', 'CERISE', 'ETOILE', 'CUIVRE', 'ARGENT',
    'CHATEAU', 'ABEILLE', 'AUTOMNE', 'COUSSIN', 'GRENIER', 'VELOURS', 'TARTINE', 'BISCUIT', 'CITRON', 'LANTERNE'],
];
export const WORDS = { en: WORDS_EN, fr: WORDS_FR };

const T = {
  en: {
    solver: (n) => `Your partner sees a secret word written in colored shapes. Find each one in your grid (row = color, column = shape) and spell the ${n}-letter word. Some labels have worn off (?): each color and each shape is used exactly once, so work out which is which. Only one way of reading the tiles makes a real word.`,
    guide: 'The password is written in colored shapes. Read them to your partner, in order: color and shape. They hold the key, but some of its labels have worn off: help them work out which is which.',
    wrong: 'Nothing happens.',
    say: 'Say the word',
    password: 'The password',
    tiles: (n) => `${n} tiles, read left to right.`,
    worn: 'Tap a worn label (?) to pencil in a guess.',
  },
  fr: {
    solver: (n) => `Ton partenaire voit un mot secret écrit en formes colorées. Retrouve chacune dans ta grille (ligne = couleur, colonne = forme) et épelle le mot de ${n} lettres. Certaines étiquettes sont effacées (?) : chaque couleur et chaque forme sert une seule fois, à vous de deviner laquelle est où. Une seule façon de lire les tuiles donne un vrai mot.`,
    guide: 'Le mot de passe est écrit en formes colorées. Lis-les à ton partenaire dans l\'ordre : couleur et forme. C\'est lui qui a la clé, mais certaines de ses étiquettes sont effacées : aide-le à deviner laquelle est où.',
    wrong: 'Il ne se passe rien.',
    say: 'Prononcer le mot',
    password: 'Le mot de passe',
    tiles: (n) => `${n} tuiles, à lire de gauche à droite.`,
    worn: 'Touche une étiquette effacée (?) pour noter une supposition au crayon.',
  },
};

const ALL_WORDS = new Set([...WORDS_EN.flat(), ...WORDS_FR.flat()]);

/** All the ways of filling the worn labels: lists of [rowColors, colShapes]. */
function readings(d) {
  const perms = (arr) => (arr.length < 2 ? [arr] : arr.flatMap((x, i) => perms([...arr.slice(0, i), ...arr.slice(i + 1)]).map((p) => [x, ...p])));
  const out = [];
  for (const rp of perms(d.hiddenRows.map((r) => d.rowColors[r]))) {
    for (const cp of perms(d.hiddenCols.map((c) => d.colShapes[c]))) {
      const rows = d.rowColors.slice();
      const cols = d.colShapes.slice();
      d.hiddenRows.forEach((r, i) => { rows[r] = rp[i]; });
      d.hiddenCols.forEach((c, i) => { cols[c] = cp[i]; });
      out.push(d.tiles.map(([color, shape]) => d.grid[rows.indexOf(color)][cols.indexOf(shape)]).join(''));
    }
  }
  return out; // the first one is the true reading
}

function generate(rng, level, houseLang = 'en') {
  const word = rng.pick((WORDS[houseLang] || WORDS_EN)[level]);
  const nRows = [1, 2, 2][level];
  const nCols = [1, 1, 2][level];
  let d;
  for (let tries = 0; tries < 300; tries++) {
    const letters = rng.shuffle(ALPHABET.split(''));
    const grid = range(5).map((r) => letters.slice(r * 5, r * 5 + 5)); // grid[row][col], display order
    const rowColors = rng.shuffle(ROWS);
    const colShapes = rng.shuffle(COLS);
    const tiles = word.split('').map((ch) => {
      const i = letters.indexOf(ch);
      return [rowColors[Math.floor(i / 5)], colShapes[i % 5]];
    });
    const hiddenRows = rng.sample(range(5), nRows).sort((a, b) => a - b);
    const hiddenCols = rng.sample(range(5), nCols).sort((a, b) => a - b);
    d = { grid, rowColors, colShapes, hiddenRows, hiddenCols, word, tiles };
    // The worn labels must matter: the word uses a worn row (and, on hard
    // rooms, a worn column), and every wrong reading is gibberish.
    const usesRow = tiles.some(([c]) => hiddenRows.includes(rowColors.indexOf(c)));
    const usesCol = tiles.some(([, sh]) => hiddenCols.includes(colShapes.indexOf(sh)));
    const matters = level === 0 ? usesRow || usesCol : level === 1 ? usesRow : usesRow && usesCol;
    const wrong = readings(d).slice(1);
    if (matters && wrong.every((w) => w !== word && !ALL_WORDS.has(w))) break;
  }
  return d;
}

const answer = (d) => d.word;
const check = (d, v) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase() === d.word;

export { readings as _readings };

export default {
  id: 'cipher',
  name: 'Grid cipher',
  flavor: [
    { en: ['The Library', 'A bookcase door, and a brass plate that wants a password spoken aloud.'],
      fr: ['La Bibliothèque', 'Une bibliothèque qui cache une porte, et une plaque de laiton qui attend un mot de passe.'] },
    { en: ['The Music Room', 'The piano lid is locked. Its lock has letters instead of numbers.'],
      fr: ['Le Salon de musique', 'Le couvercle du piano est verrouillé. Sa serrure a des lettres au lieu de chiffres.'] },
    { en: ['The Nursery', 'Painted wooden blocks are scattered on the floor. The toy chest needs a word.'],
      fr: ['La Chambre d\'enfant', 'Des cubes en bois peints jonchent le sol. Le coffre à jouets réclame un mot.'] },
  ],
  generate,
  answer,
  check,
  solverHint: (d) => tr(T).solver(d.word.length),
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    // Worn labels can be tapped to pencil in a guess among the missing ones.
    const guessBtn = (options, draw) => {
      let k = -1;
      const b = h('button', { class: 'worn' });
      const paint = () => b.replaceChildren(...draw(k < 0 ? null : options[k]));
      b.addEventListener('click', () => {
        audio.unlock();
        audio.click();
        k = k + 1 >= options.length ? -1 : k + 1;
        paint();
      });
      paint();
      return b;
    };
    const missingShapes = d.hiddenCols.map((c) => d.colShapes[c]).sort();
    const missingColors = d.hiddenRows.map((r) => d.rowColors[r]).sort();
    const colHead = (shape, c) => (d.hiddenCols.includes(c)
      ? guessBtn(missingShapes, (g) => [h('span', { class: 'q' }, g ? shapeSvg(g, 'white', { size: 18, cls: 'pencil' }) : '?')])
      : shapeSvg(shape, 'white', { size: 26 }));
    const rowHead = (color, r) => (d.hiddenRows.includes(r)
      ? guessBtn(missingColors, (g) => (g
        ? [h('span', { class: 'swatch pencil', style: { background: `var(--c-${g})` } }), h('small', {}, `${cap(colorName(g))}?`)]
        : [h('span', { class: 'swatch blank' }, '?'), h('small', {}, '?')]))
      : [h('span', { class: 'swatch', style: { background: `var(--c-${color})` } }), h('small', {}, cap(colorName(color)))]);
    const table = h('table', { class: 'cipher-grid' },
      h('tr', {}, h('th', {}), d.colShapes.map((sh, c) => h('th', {}, colHead(sh, c)))),
      d.rowColors.map((color, r) => h('tr', {},
        h('th', {}, rowHead(color, r)),
        d.grid[r].map((ch) => h('td', {}, ch)))));
    const input = h('input', {
      class: 'word-input',
      maxlength: d.word.length,
      autocomplete: 'off',
      autocapitalize: 'characters',
      spellcheck: 'false',
      placeholder: '_ '.repeat(d.word.length).trim(),
    });
    const go = h('button', { class: 'btn primary', type: 'submit' }, tr(T).say);
    const form = h('form', {
      class: 'word-form',
      onsubmit: (e) => {
        e.preventDefault();
        audio.unlock();
        if (check(d, input.value)) {
          input.blur();
          ctx.solve();
          return;
        }
        audio.fail();
        ctx.mistake();
        shake(input);
        ctx.toast(tr(T).wrong);
        input.value = '';
        cooldown(go, 2);
      },
    }, input, go);
    return h('div', { class: 'puzzle cipher' }, table, h('p', { class: 'small center' }, tr(T).worn), form);
  },

  renderGuide(d) {
    return note(
      h('h3', {}, tr(T).password),
      h('div', { class: 'tiles' }, d.tiles.map(([color, shape]) => h('div', { class: 'tile' }, shapeSvg(shape, color, { size: 46 })))),
      h('p', { class: 'small' }, tr(T).tiles(d.tiles.length)),
    );
  },
};
