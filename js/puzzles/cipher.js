// Grid cipher: the guide sees a word written as colored-shape tiles; the
// solver holds the grid that maps (color row, shape column) to letters.
import { h, cap, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import { shapeSvg } from '../art.js';
import * as audio from '../audio.js';

const ROWS = ['red', 'blue', 'green', 'yellow', 'purple'];
const COLS = ['circle', 'square', 'triangle', 'star', 'heart'];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXY'; // 25 letters, no Z

const WORDS = [
  ['LAMP', 'MOON', 'FERN', 'LEAF', 'BOOK', 'DOOR', 'BELL', 'WIND', 'RAIN', 'STAR', 'SNOW', 'TREE', 'BIRD', 'FISH',
    'ROSE', 'GOLD', 'MINT', 'PEAR', 'KITE', 'NEST', 'SAIL', 'TIDE', 'WAVE', 'CAKE', 'HOME', 'SOUP', 'WOLF', 'OWLS'],
  ['HONEY', 'CLOUD', 'STONE', 'RIVER', 'MAPLE', 'OCEAN', 'TULIP', 'GRAPE', 'FROST', 'EMBER', 'BLOOM', 'CABIN',
    'LEMON', 'MELON', 'PIANO', 'ROBIN', 'SPOON', 'CHAIR', 'TOWER', 'CANDY', 'FLUTE', 'QUILT', 'TORCH', 'OTTER'],
  ['CANDLE', 'GARDEN', 'FOREST', 'VELVET', 'PILLOW', 'MEADOW', 'BUTTER', 'COPPER', 'WILLOW', 'KITTEN', 'CASTLE',
    'ORCHID', 'POCKET', 'SILVER', 'TEAPOT', 'PLANET', 'SUMMER', 'WINTER', 'AUTUMN', 'LANTERN', 'BLANKET', 'MUFFIN'],
];

function generate(rng, level) {
  const letters = rng.shuffle(ALPHABET.split(''));
  const grid = ROWS.map((_, r) => letters.slice(r * 5, r * 5 + 5)); // grid[row][col]
  const word = rng.pick(WORDS[level]);
  const tiles = word.split('').map((ch) => {
    const i = letters.indexOf(ch);
    return [Math.floor(i / 5), i % 5];
  });
  return { grid, word, tiles };
}

const answer = (d) => d.word;
const check = (d, v) => v.trim().toUpperCase() === d.word;

export default {
  id: 'cipher',
  name: 'Grid cipher',
  flavor: [
    { room: 'The Library', text: 'A bookcase door, and a brass plate that wants a password spoken aloud.' },
    { room: 'The Music Room', text: 'The piano lid is locked. Its lock has letters instead of numbers.' },
    { room: 'The Nursery', text: 'Painted wooden blocks are scattered on the floor. The toy chest needs a word.' },
  ],
  generate,
  answer,
  check,
  solverHint: (d) => `Your partner sees a secret word written in colored shapes. Find each one in your grid (row = color, column = shape) and spell the ${d.word.length}-letter word.`,
  guideHint: () => 'The password is written in colored shapes. Read them to your partner, in order: color and shape. They hold the key.',

  renderSolver(d, ctx) {
    const table = h('table', { class: 'cipher-grid' },
      h('tr', {}, h('th', {}), COLS.map((c) => h('th', {}, shapeSvg(c, 'white', { size: 26 })))),
      ROWS.map((color, r) => h('tr', {},
        h('th', {}, h('span', { class: 'swatch', style: { background: `var(--c-${color})` }, title: color }), h('small', {}, cap(color))),
        d.grid[r].map((ch) => h('td', {}, ch)))));
    const input = h('input', {
      class: 'word-input',
      maxlength: d.word.length,
      autocomplete: 'off',
      autocapitalize: 'characters',
      spellcheck: 'false',
      placeholder: '_ '.repeat(d.word.length).trim(),
    });
    const go = h('button', { class: 'btn primary', type: 'submit' }, 'Say the word');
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
        ctx.toast('Nothing happens.');
        input.value = '';
        cooldown(go, 2);
      },
    }, input, go);
    return h('div', { class: 'puzzle cipher' }, table, form);
  },

  renderGuide(d) {
    return note(
      h('h3', {}, 'The password'),
      h('div', { class: 'tiles' }, d.tiles.map(([r, c]) => h('div', { class: 'tile' }, shapeSvg(COLS[c], ROWS[r], { size: 46 })))),
      h('p', { class: 'small' }, `${d.tiles.length} tiles, read left to right.`),
    );
  },
};
