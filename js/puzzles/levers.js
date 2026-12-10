// Lever wiring: the solver knows which lamps must glow and has the levers;
// the guide knows which lamps each lever is wired to. Each lever FLIPS its
// lamps, so the puzzle is a tiny XOR system with exactly one solution.
import { h, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import { shapeSvg } from '../art.js';
import * as audio from '../audio.js';
import { range } from '../rng.js';
import { tr, shapeName } from '../i18n.js';

const T = {
  en: {
    lamp: (shape) => `${shape.charAt(0).toUpperCase()}${shape.slice(1)} lamp`,
    solver: 'Some lamps must glow and the others must stay dark. Your partner knows how the levers are wired. Set the levers, then throw the main switch.',
    guide: 'You have the wiring diagram. Pulling a lever flips its lamps: off ones turn on, on ones turn off. Ask your partner which lamps must glow, then work out the levers together.',
    must: 'must glow',
    dark: 'stay dark',
    tap: 'Tap a lever to pull it down (tap again to push it back up).',
    wrong: 'Sparks fly… the lamps don\'t match. The switch needs to cool down.',
    go: 'Throw the main switch',
    diagram: 'Wiring diagram',
    lever: (i) => `Lever ${i}`,
    flips: '→ flips',
    note: 'All lamps start dark. A lamp flipped by two pulled levers ends up dark again.',
  },
  fr: {
    lamp: (shape) => `Lampe ${shape}`,
    solver: 'Certaines lampes doivent briller et les autres rester éteintes. Ton partenaire sait comment les leviers sont câblés. Règle les leviers, puis abaisse l\'interrupteur général.',
    guide: 'Tu as le schéma de câblage. Tirer un levier inverse ses lampes : les éteintes s\'allument, les allumées s\'éteignent. Demande à ton partenaire quelles lampes doivent briller, puis trouvez les leviers ensemble.',
    must: 'doit briller',
    dark: 'éteinte',
    tap: 'Touche un levier pour l\'abaisser (touche encore pour le relever).',
    wrong: 'Des étincelles… les lampes ne correspondent pas. L\'interrupteur doit refroidir.',
    go: 'Abaisser l\'interrupteur général',
    diagram: 'Schéma de câblage',
    lever: (i) => `Levier ${i}`,
    flips: '→ inverse',
    note: 'Toutes les lampes sont éteintes au départ. Une lampe inversée par deux leviers tirés se retrouve éteinte.',
  },
};

export const LAMPS = [
  { shape: 'star', color: 'yellow' },
  { shape: 'moon', color: 'blue' },
  { shape: 'heart', color: 'pink' },
  { shape: 'diamond', color: 'green' },
  { shape: 'circle', color: 'orange' },
  { shape: 'triangle', color: 'purple' },
];

const popcount = (m) => m.toString(2).split('1').length - 1;

/** Is the set of n bitmasks linearly independent over GF(2)? */
export function independent(masks) {
  const basis = [];
  for (let m of masks) {
    for (const b of basis) m = Math.min(m, m ^ b);
    if (!m) return false;
    basis.push(m);
  }
  return true;
}

export function lampsFor(d, leverMask) {
  let out = 0;
  d.wiring.forEach((m, i) => {
    if (leverMask & (1 << i)) out ^= m;
  });
  return out;
}

function generate(rng, level) {
  const n = [4, 5, 6][level];
  const [lo, hi] = level === 0 ? [1, 2] : [2, 3];
  for (;;) {
    const wiring = range(n).map(() => {
      const lamps = rng.sample(range(n), rng.int(lo, hi));
      return lamps.reduce((m, l) => m | (1 << l), 0);
    });
    if (!independent(wiring)) continue;
    const solution = rng.int(1, (1 << n) - 2);
    if (popcount(solution) < 2) continue;
    const d = { n, wiring, target: 0 };
    d.target = lampsFor(d, solution);
    if (d.target === 0) continue;
    return d;
  }
}

function answer(d) {
  for (let m = 0; m < 1 << d.n; m++) if (lampsFor(d, m) === d.target) return m;
  return -1;
}

const check = (d, mask) => lampsFor(d, mask) === d.target;

const lampName = (i) => tr(T).lamp(shapeName(LAMPS[i].shape));
const lampIcon = (i, size = 30) => shapeSvg(LAMPS[i].shape, LAMPS[i].color, { size });

export default {
  id: 'levers',
  name: 'Lever wiring',
  flavor: [
    { en: ['The Lamp Room', 'A row of odd-shaped lamps, a row of levers, and a heavy main switch.'],
      fr: ['La Salle des lampes', 'Une rangée de lampes aux formes bizarres, une rangée de leviers et un lourd interrupteur général.'] },
    { en: ['The Greenhouse', 'Grow-lamps hang over sleeping plants. The door is wired to the lights.'],
      fr: ['La Serre', 'Des lampes de culture pendent au-dessus des plantes endormies. La porte est reliée aux lumières.'] },
    { en: ['The Theatre', 'An empty stage. The lighting desk controls the trapdoor out.'],
      fr: ['Le Théâtre', 'Une scène vide. La console d\'éclairage commande la trappe de sortie.'] },
  ],
  generate,
  answer,
  answerText: (d) => { const m = answer(d); return `Pull levers ${range(d.n).filter((i) => m & (1 << i)).map((i) => i + 1).join(', ')}, leave the rest up.`; },
  check,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    let mask = 0;
    const lamps = h('div', { class: 'lamp-row' }, range(d.n).map((i) => {
      const on = (d.target >> i) & 1;
      return h('div', { class: `lamp-slot ${on ? 'must' : ''}` }, lampIcon(i, 36),
        h('small', {}, on ? tr(T).must : tr(T).dark));
    }));
    const levers = range(d.n).map((i) => {
      const b = h('button', { class: 'lever' }, h('span', { class: 'lever-handle' }), h('small', {}, String(i + 1)));
      b.addEventListener('click', () => {
        audio.unlock();
        audio.click();
        mask ^= 1 << i;
        b.classList.toggle('down', !!(mask & (1 << i)));
      });
      return b;
    });
    const box = h('div', { class: 'lever-row' }, levers);
    const go = h('button', {
      class: 'btn primary',
      onclick: () => {
        if (check(d, mask)) {
          ctx.solve();
          return;
        }
        audio.fail();
        ctx.mistake();
        shake(box);
        ctx.toast(tr(T).wrong);
        cooldown(go, 3);
      },
    }, tr(T).go);
    return h('div', { class: 'puzzle levers' }, lamps,
      h('p', { class: 'small center' }, tr(T).tap),
      box, go);
  },

  renderGuide(d) {
    return note(
      h('h3', {}, tr(T).diagram),
      h('div', { class: 'wiring' }, range(d.n).map((i) => h('div', { class: 'wire-row' },
        h('span', { class: 'wire-lever' }, tr(T).lever(i + 1)),
        h('span', { class: 'wire-arrow' }, tr(T).flips),
        h('span', { class: 'wire-lamps' }, range(d.n).filter((l) => (d.wiring[i] >> l) & 1)
          .map((l) => h('span', { class: 'wire-lamp' }, lampIcon(l, 24), lampName(l))))))),
      h('p', { class: 'small' }, tr(T).note),
    );
  },
};
