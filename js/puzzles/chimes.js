// Chimes: the guide sees a melody written as dots at different heights; the
// solver has five chimes in a jumbled order and must find the notes by ear.
import { h, s } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { range } from '../rng.js';
import { tr } from '../i18n.js';

const T = {
  en: {
    solver: (n, cue) => `🔊 Sound on! Your chimes are jumbled. Your partner has the tune. Find the high and low notes by ear, then play all ${n} notes in order.${cue ? ' Hint: longer chimes sound lower.' : ''}`,
    guide: 'You have the sheet music. Higher dots are higher notes. Your partner\'s chimes are jumbled, so you can\'t say "the third one". Describe the tune: low, high, a bit lower…',
    tap: 'Tap a chime to ring it. The door opens as soon as the last notes you played match the tune.',
    sheet: 'Sheet music',
    high: 'high',
    low: 'low',
    note: (n) => `The tune has ${n} notes. Each line is one of the five notes, from lowest (bottom) to highest (top).`,
  },
  fr: {
    solver: (n, cue) => `🔊 Monte le son ! Tes carillons sont dans le désordre. Ton partenaire a la mélodie. Repère à l\'oreille les notes aiguës et graves, puis joue les ${n} notes dans l\'ordre.${cue ? ' Astuce : les tubes les plus longs sont les plus graves.' : ''}`,
    guide: 'Tu as la partition. Plus le point est haut, plus la note est aiguë. Les carillons de ton partenaire sont mélangés : impossible de dire « le troisième ». Décris la mélodie : grave, aigu, un peu plus bas…',
    tap: 'Touche un carillon pour le faire sonner. La porte s\'ouvre dès que tes dernières notes correspondent à la mélodie.',
    sheet: 'Partition',
    high: 'aigu',
    low: 'grave',
    note: (n) => `La mélodie a ${n} notes. Chaque ligne est l\'une des cinq notes, de la plus grave (en bas) à la plus aiguë (en haut).`,
  },
};

// Pentatonic scale: every combination sounds pleasant.
const FREQS = [392.0, 440.0, 523.25, 587.33, 659.25];
const BAR_COLORS = ['#ef6b5f', '#f59a4a', '#f5cd4b', '#55c27f', '#5e93f0'];

function generate(rng, level) {
  const perm = rng.shuffle(range(5)); // perm[position] = pitch (0 = lowest)
  const len = [4, 5, 6][level];
  const melody = [];
  while (melody.length < len) {
    const p = rng.int(0, 4);
    if (p !== melody[melody.length - 1]) melody.push(p);
  }
  return { perm, melody, lengthCue: level === 0 };
}

const answer = (d) => d.melody.map((p) => d.perm.indexOf(p));

/** taps = chime positions; solved when the last notes played match. */
function check(d, taps) {
  if (taps.length < d.melody.length) return false;
  const tail = taps.slice(-d.melody.length);
  return tail.every((pos, i) => d.perm[pos] === d.melody[i]);
}

export default {
  id: 'chimes',
  name: 'Wind chimes',
  flavor: [
    { en: ['The Bell Tower', 'Five chimes sway in the draught. A music box on the wall waits for a tune.'],
      fr: ['Le Clocher', 'Cinq carillons se balancent dans le courant d\'air. Une boîte à musique murale attend une mélodie.'] },
    { en: ['The Conservatory', 'Glass chimes hang among the ferns. The door hums, as if waiting for a song.'],
      fr: ['Le Jardin d\'hiver', 'Des carillons de verre pendent parmi les fougères. La porte fredonne, comme si elle attendait une chanson.'] },
    { en: ['The Porch', 'Wind chimes tinkle over the porch swing. The gate opens with the right tune.'],
      fr: ['Le Porche', 'Des carillons tintent au-dessus de la balancelle. Le portail s\'ouvre avec la bonne mélodie.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Tap chimes ${answer(d).map((i) => i + 1).join(' ')} (counting from the left)`,
  check,
  solverHint: (d) => tr(T).solver(d.melody.length, d.lengthCue),
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    const taps = [];
    let done = false;
    const bars = range(5).map((pos) => {
      const pitch = d.perm[pos];
      const len = d.lengthCue ? 92 - pitch * 12 : 70;
      const bar = h('button', { class: 'chime', style: { '--len': `${len}%`, '--col': BAR_COLORS[pos] } },
        h('span', { class: 'chime-string' }), h('span', { class: 'chime-bar' }));
      bar.addEventListener('click', () => {
        if (done) return;
        audio.chime(FREQS[pitch]);
        bar.classList.remove('ring');
        void bar.offsetWidth;
        bar.classList.add('ring');
        taps.push(pos);
        if (check(d, taps)) {
          done = true;
          setTimeout(() => ctx.solve(), 900);
        }
      });
      return bar;
    });
    return h('div', { class: 'puzzle chimes' },
      h('div', { class: 'chime-rack' }, h('div', { class: 'chime-beam' }), h('div', { class: 'chime-row' }, bars)),
      h('p', { class: 'small center' }, tr(T).tap));
  },

  renderGuide(d) {
    const W = 20 + d.melody.length * 22;
    return note(
      h('h3', {}, tr(T).sheet),
      s('svg', { viewBox: `0 0 ${W} 70`, class: 'staff' },
        range(5).map((i) => s('line', { x1: 4, x2: W - 4, y1: 10 + i * 12, y2: 10 + i * 12, class: 'staff-line' })),
        s('text', { x: 6, y: 8, class: 'staff-label' }, tr(T).high),
        s('text', { x: 6, y: 68, class: 'staff-label' }, tr(T).low),
        d.melody.map((p, i) => s('g', {},
          s('circle', { cx: 24 + i * 22, cy: 58 - p * 12, r: 5.2, class: 'staff-note' }),
          s('text', { x: 24 + i * 22, y: 58 - p * 12 + 2.2, class: 'staff-num', 'text-anchor': 'middle' }, String(i + 1))))),
      h('p', { class: 'small' }, tr(T).note(d.melody.length)),
    );
  },
};
