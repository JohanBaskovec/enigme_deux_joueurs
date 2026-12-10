// Grid cipher: the guide sees a word written as colored-shape tiles; the
// solver holds the grid that maps (color row, shape column) to letters.
import { h, cap, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import { shapeSvg } from '../art.js';
import * as audio from '../audio.js';
import { tr, colorName } from '../i18n.js';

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
    solver: (n) => `Your partner sees a secret word written in colored shapes. Find each one in your grid (row = color, column = shape) and spell the ${n}-letter word.`,
    guide: 'The password is written in colored shapes. Read them to your partner, in order: color and shape. They hold the key.',
    wrong: 'Nothing happens.',
    say: 'Say the word',
    password: 'The password',
    tiles: (n) => `${n} tiles, read left to right.`,
  },
  fr: {
    solver: (n) => `Ton partenaire voit un mot secret écrit en formes colorées. Retrouve chacune dans ta grille (ligne = couleur, colonne = forme) et épelle le mot de ${n} lettres.`,
    guide: 'Le mot de passe est écrit en formes colorées. Lis-les à ton partenaire dans l\'ordre : couleur et forme. C\'est lui qui a la clé.',
    wrong: 'Il ne se passe rien.',
    say: 'Prononcer le mot',
    password: 'Le mot de passe',
    tiles: (n) => `${n} tuiles, à lire de gauche à droite.`,
  },
};

function generate(rng, level, houseLang = 'en') {
  const letters = rng.shuffle(ALPHABET.split(''));
  const grid = ROWS.map((_, r) => letters.slice(r * 5, r * 5 + 5)); // grid[row][col]
  const word = rng.pick((WORDS[houseLang] || WORDS_EN)[level]);
  const tiles = word.split('').map((ch) => {
    const i = letters.indexOf(ch);
    return [Math.floor(i / 5), i % 5];
  });
  return { grid, word, tiles };
}

const answer = (d) => d.word;
const check = (d, v) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase() === d.word;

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
    const table = h('table', { class: 'cipher-grid' },
      h('tr', {}, h('th', {}), COLS.map((c) => h('th', {}, shapeSvg(c, 'white', { size: 26 })))),
      ROWS.map((color, r) => h('tr', {},
        h('th', {}, h('span', { class: 'swatch', style: { background: `var(--c-${color})` }, title: colorName(color) }), h('small', {}, cap(colorName(color)))),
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
        shake(input);
        ctx.toast(tr(T).wrong);
        input.value = '';
        cooldown(go, 2);
      },
    }, input, go);
    return h('div', { class: 'puzzle cipher' }, table, form);
  },

  renderGuide(d) {
    return note(
      h('h3', {}, tr(T).password),
      h('div', { class: 'tiles' }, d.tiles.map(([r, c]) => h('div', { class: 'tile' }, shapeSvg(COLS[c], ROWS[r], { size: 46 })))),
      h('p', { class: 'small' }, tr(T).tiles(d.tiles.length)),
    );
  },
};
