// Chimes: the guide sees a melody written as dots at different heights; the
// solver has five chimes in a jumbled order and must find the notes by ear.
import { h, s } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { range } from '../rng.js';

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
    { room: 'The Bell Tower', text: 'Five chimes sway in the draught. A music box on the wall waits for a tune.' },
    { room: 'The Conservatory', text: 'Glass chimes hang among the ferns. The door hums, as if waiting for a song.' },
    { room: 'The Porch', text: 'Wind chimes tinkle over the porch swing. The gate opens with the right tune.' },
  ],
  generate,
  answer,
  check,
  solverHint: (d) => `🔊 Sound on! Your chimes are jumbled. Your partner has the tune. Find the high and low notes by ear, then play all ${d.melody.length} notes in order.${d.lengthCue ? ' Hint: longer chimes sound lower.' : ''}`,
  guideHint: () => 'You have the sheet music. Higher dots are higher notes. Your partner\'s chimes are jumbled, so you can\'t say "the third one". Describe the tune: low, high, a bit lower…',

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
      h('p', { class: 'small center' }, 'Tap a chime to ring it. The door opens as soon as the last notes you played match the tune.'));
  },

  renderGuide(d) {
    const W = 20 + d.melody.length * 22;
    return note(
      h('h3', {}, 'Sheet music'),
      s('svg', { viewBox: `0 0 ${W} 70`, class: 'staff' },
        range(5).map((i) => s('line', { x1: 4, x2: W - 4, y1: 10 + i * 12, y2: 10 + i * 12, class: 'staff-line' })),
        s('text', { x: 6, y: 8, class: 'staff-label' }, 'high'),
        s('text', { x: 6, y: 68, class: 'staff-label' }, 'low'),
        d.melody.map((p, i) => s('g', {},
          s('circle', { cx: 24 + i * 22, cy: 58 - p * 12, r: 5.2, class: 'staff-note' }),
          s('text', { x: 24 + i * 22, y: 58 - p * 12 + 2.2, class: 'staff-num', 'text-anchor': 'middle' }, String(i + 1))))),
      h('p', { class: 'small' }, `The tune has ${d.melody.length} notes. Each line is one of the five notes, from lowest (bottom) to highest (top).`),
    );
  },
};
