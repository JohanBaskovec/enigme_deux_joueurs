// The lighthouse: the solver watches a lamp flash a word in short and long
// flashes; the guide has the lighthouse's code book (made up for each house,
// so knowing Morse code doesn't help). One describes, the other decodes.
import { h, s, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { WORDS } from './cipher.js';

const fold = (v) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase();

const T = {
  en: {
    solver: (n) => `Watch the lamp: short and long flashes spell a ${n}-letter word, one letter at a time. Your partner has the code book. Describe the flashes, then send the word.`,
    guide: 'You have the lighthouse code book. Your partner sees the lamp flashing. Turn the flashes they describe into letters.',
    replay: 'Start again',
    slower: 'Slower',
    faster: 'Faster',
    go: 'Send the word',
    wrong: 'The lamp keeps blinking. That\'s not the word.',
    book: 'Lighthouse code book',
    legend: 'A dot is a short flash, a dash a long one. A short darkness separates letters; a long darkness means the word starts again.',
  },
  fr: {
    solver: (n) => `Regarde la lampe : des éclats courts et longs forment un mot de ${n} lettres, une lettre à la fois. Ton partenaire a le code. Décris les éclats, puis envoie le mot.`,
    guide: 'Tu as le code du phare. Ton partenaire voit la lampe clignoter. Transforme en lettres les éclats que ton partenaire décrit.',
    replay: 'Recommencer',
    slower: 'Plus lent',
    faster: 'Plus vite',
    go: 'Envoyer le mot',
    wrong: 'La lampe continue de clignoter. Ce n\'est pas le mot.',
    book: 'Code du phare',
    legend: 'Un point est un éclat court, un trait un éclat long. Une courte obscurité sépare les lettres ; une longue obscurité signifie que le mot recommence.',
  },
};

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function patterns(minLen, maxLen) {
  const out = [];
  for (let len = minLen; len <= maxLen; len++) {
    for (let m = 0; m < 1 << len; m++) {
      out.push(Array.from({ length: len }, (_, i) => ((m >> (len - 1 - i)) & 1 ? '-' : '.')).join(''));
    }
  }
  return out;
}

function generate(rng, level, houseLang = 'en') {
  const word = rng.pick((WORDS[houseLang] || WORDS.en)[level]);
  const [minLen, maxLen] = [[1, 3], [2, 4], [3, 4]][level];
  const size = [10, 14, 20][level];
  const letters = [...new Set(word)];
  const decoys = rng.sample(ALPHABET.split('').filter((c) => !letters.includes(c)), size - letters.length);
  const book = letters.concat(decoys);
  const pats = rng.sample(patterns(minLen, maxLen), book.length);
  const code = Object.fromEntries(book.map((c, i) => [c, pats[i]]));
  // Easy rooms list the book by signal (quick to look up), harder ones by letter.
  const order = level === 0
    ? book.slice().sort((a, b) => code[a].length - code[b].length || (code[a] < code[b] ? -1 : 1))
    : book.slice().sort();
  return { word, code, order };
}

const answer = (d) => d.word;
const check = (d, v) => fold(v) === d.word;

function signal(p) {
  return h('span', { class: 'signal' }, p.split('').map((c) => h('span', { class: c === '.' ? 'sig-dot' : 'sig-dash' })));
}

export default {
  id: 'lighthouse',
  name: 'The lighthouse',
  flavor: [
    { en: ['The Lighthouse Room', 'A tiny lighthouse on the mantelpiece blinks patiently in the dark.'],
      fr: ['La Salle du phare', 'Un petit phare sur la cheminée clignote patiemment dans le noir.'] },
    { en: ['The Harbor Window', 'Out in the night, a lamp is signaling. Someone left a code book by the window.'],
      fr: ['La Fenêtre du port', 'Dehors, dans la nuit, une lampe fait des signaux. Quelqu\'un a laissé un carnet de codes près de la fenêtre.'] },
    { en: ['The Signal Tower', 'At the top of the spiral stairs, a brass lamp flashes on and off.'],
      fr: ['La Tour des signaux', 'En haut de l\'escalier en colimaçon, une lampe de cuivre s\'allume et s\'éteint.'] },
  ],
  generate,
  answer,
  answerText: (d) => `${d.word}: ${d.word.split('').map((c) => d.code[c]).join('  ')}`,
  check,
  solverHint: (d) => tr(T).solver(d.word.length),
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    const L = tr(T);
    const beam = s('path', { d: 'M50 30 L4 14 L4 46 Z M50 30 L96 14 L96 46 Z', class: 'lh-beam' });
    const lamp = s('circle', { cx: 50, cy: 30, r: 6, class: 'lh-lamp' });
    const svg = s('svg', { viewBox: '0 0 100 120', class: 'lighthouse' },
      beam,
      s('path', { d: 'M40 40 L60 40 L66 112 L34 112 Z', class: 'lh-tower' }),
      s('path', { d: 'M38.6 58 L61.4 58 L62.6 70 L37.4 70 Z M36.7 84 L63.3 84 L64.4 96 L35.6 96 Z', class: 'lh-stripe' }),
      s('rect', { x: 41, y: 22, width: 18, height: 18, rx: 2, class: 'lh-room' }),
      s('path', { d: 'M38 22 L50 12 L62 22 Z', class: 'lh-roof' }),
      lamp,
      s('rect', { x: 26, y: 112, width: 48, height: 6, rx: 2, class: 'lh-rock' }));

    // The flashing loop. Timings are multiples of one unit.
    let unit = 300;
    const steps = [];
    d.word.split('').forEach((c, li) => {
      d.code[c].split('').forEach((sym, si) => {
        steps.push([true, sym === '.' ? 1 : 3]);
        steps.push([false, si === d.code[c].length - 1 ? (li === d.word.length - 1 ? 12 : 4.5) : 1.3]);
      });
    });
    let idx = 0;
    let timer = null;
    let seen = false;
    const run = () => {
      if (svg.isConnected) seen = true;
      else if (seen) return; // the screen is gone
      const [on, len] = steps[idx];
      svg.classList.toggle('lit', on);
      if (on) audio.beep(len * unit / 1000);
      idx = (idx + 1) % steps.length;
      timer = setTimeout(run, len * unit);
    };
    const restart = () => {
      clearTimeout(timer);
      svg.classList.remove('lit');
      idx = 0;
      timer = setTimeout(run, 1200);
    };
    restart();
    ctx.onCleanup(() => clearTimeout(timer));

    const speed = h('button', { class: 'btn' }, L.slower);
    speed.addEventListener('click', () => {
      unit = unit === 300 ? 520 : 300;
      speed.textContent = unit === 300 ? L.slower : L.faster;
      restart();
    });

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
          clearTimeout(timer);
          ctx.solve();
          return;
        }
        audio.fail();
        shake(input);
        ctx.toast(L.wrong);
        input.value = '';
        cooldown(go, 2);
      },
    }, input, go);
    return h('div', { class: 'puzzle lighthouse-p' }, svg,
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { audio.unlock(); restart(); } }, L.replay), speed),
      form);
  },

  renderGuide(d) {
    const L = tr(T);
    return note(
      h('h3', {}, L.book),
      h('div', { class: 'code-book' }, d.order.map((c) => h('div', { class: 'code-entry' }, h('b', {}, c), signal(d.code[c])))),
      h('p', { class: 'small' }, L.legend),
    );
  },
};
