// The stencil (a Cardan grille): the guide holds a card with holes cut in it;
// the solver has a grid of letters. Laid on the grid, the holes reveal a word.
// On hard rooms the card is drawn turned and must be turned back mentally.
import { h, s, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { range } from '../rng.js';
import { WORDS } from './cipher.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPRSTUVWY';
const fold = (v) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase();

const T = {
  en: {
    solver: (n) => `Your partner holds a card with holes in it. Laid on your grid, the holes show a ${n}-letter word, read row by row from the top left. Find out where the holes are.`,
    guide: (rot) => `You hold a stencil card. Help your partner find the letters under its holes, row by row from the top left.${rot ? ` Careful: the card is drawn ${['', 'turned a quarter turn clockwise', 'upside down', 'turned a quarter turn anticlockwise'][rot]}. The ★ marks the corner that goes on the top left of your partner's grid: turn the card back in your head.` : ''}`,
    go: 'Say the word',
    wrong: 'Nothing happens.',
    card: 'Stencil card',
    hint: (n) => `The card is the same size as your partner's grid: ${n} × ${n} squares.`,
  },
  fr: {
    solver: (n) => `Ton partenaire a une carte percée de trous. Posée sur ta grille, elle laisse voir un mot de ${n} lettres, à lire ligne par ligne depuis le coin en haut à gauche. Trouvez où sont les trous.`,
    guide: (rot) => `Tu as une carte à trous. Aide ton partenaire à trouver les lettres sous les trous, ligne par ligne depuis le coin en haut à gauche.${rot ? ` Attention : la carte est dessinée ${['', 'tournée d\'un quart de tour vers la droite', 'à l\'envers', 'tournée d\'un quart de tour vers la gauche'][rot]}. L\'étoile ★ marque le coin qui va en haut à gauche de la grille de ton partenaire : retourne la carte dans ta tête.` : ''}`,
    go: 'Prononcer le mot',
    wrong: 'Il ne se passe rien.',
    card: 'Carte à trous',
    hint: (n) => `La carte a la même taille que la grille de ton partenaire : ${n} × ${n} cases.`,
  },
};

function generate(rng, level, houseLang = 'en') {
  const n = [5, 5, 6][level];
  const word = rng.pick((WORDS[houseLang] || WORDS.en)[level]);
  const holes = rng.sample(range(n * n), word.length).sort((a, b) => a - b);
  const grid = range(n * n).map(() => rng.pick(ALPHABET.split('')));
  holes.forEach((cell, i) => { grid[cell] = word[i]; });
  return { n, grid, holes, word, rot: level === 2 ? rng.int(1, 3) : 0 };
}

const answer = (d) => d.word;
const check = (d, v) => fold(v) === d.word;

/** Where cell (r, c) appears once the card is turned clockwise `rot` times. */
function turned(n, r, c, rot) {
  let rr = r;
  let cc = c;
  for (let i = 0; i < rot; i++) [rr, cc] = [cc, n - 1 - rr];
  return [rr, cc];
}

export default {
  id: 'stencil',
  name: 'The stencil',
  flavor: [
    { en: ['The Spy\'s Study', 'A letter full of nonsense on the desk. The real message hides between the lines.'],
      fr: ['Le Cabinet de l\'espion', 'Une lettre absurde sur le bureau. Le vrai message se cache entre les lignes.'] },
    { en: ['The Embroidery Room', 'A sampler covered in letters, and a card full of holes in the sewing box.'],
      fr: ['L\'Atelier de broderie', 'Un canevas couvert de lettres, et une carte pleine de trous dans la boîte à couture.'] },
    { en: ['The Newspaper Room', 'Stacks of old newspapers. One page has a grid of letters circled in red.'],
      fr: ['La Salle des journaux', 'Des piles de vieux journaux. Une page porte une grille de lettres entourée de rouge.'] },
  ],
  generate,
  answer,
  check,
  solverHint: (d) => tr(T).solver(d.word.length),
  guideHint: (d) => tr(T).guide(d.rot),

  renderSolver(d, ctx) {
    const L = tr(T);
    const grid = h('div', { class: 'letter-grid', style: { '--n': d.n } }, d.grid.map((ch) => h('span', {}, ch)));
    const input = h('input', {
      class: 'word-input', maxlength: d.word.length, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
      placeholder: '_ '.repeat(d.word.length).trim(),
    });
    const go = h('button', { class: 'btn primary', type: 'submit' }, L.go);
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
        ctx.toast(L.wrong);
        input.value = '';
        cooldown(go, 2);
      },
    }, input, go);
    return h('div', { class: 'puzzle stencil' }, grid, form);
  },

  renderGuide(d) {
    const L = tr(T);
    const C = 10;
    const size = d.n * C;
    const cells = [];
    for (let r = 0; r < d.n; r++) {
      for (let c = 0; c < d.n; c++) {
        const [tr2, tc] = turned(d.n, r, c, d.rot);
        const hole = d.holes.includes(r * d.n + c);
        cells.push(s('rect', {
          x: tc * C + 1.2, y: tr2 * C + 1.2, width: C - 2.4, height: C - 2.4, rx: 1.2,
          class: hole ? 'stencil-hole' : 'stencil-cell',
        }));
      }
    }
    // The ★ marks the card's top-left corner.
    const [sr, sc] = turned(d.n, 0, 0, d.rot);
    const sx = sc === 0 ? -3.5 : size + 3.5;
    const sy = sr === 0 ? -1.5 : size + 6.5;
    return note(
      h('h3', {}, L.card),
      s('svg', { viewBox: `-8 -8 ${size + 16} ${size + 16}`, class: 'stencil-card' },
        s('rect', { x: -2, y: -2, width: size + 4, height: size + 4, rx: 2, class: 'stencil-board' }),
        cells,
        d.rot ? s('text', { x: sx, y: sy, class: 'stencil-star', 'text-anchor': 'middle' }, '★') : null),
      h('p', { class: 'small' }, L.hint(d.n)),
    );
  },
};
