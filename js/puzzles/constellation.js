// Constellation: the solver sees a sky full of stars; the guide has a chart
// showing only the constellation (possibly turned) and where it sits.
import { h, s, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import * as audio from '../audio.js';
import { range } from '../rng.js';
import { tr } from '../i18n.js';

const T = {
  en: {
    solver: (k) => `Tap the ${k} stars that form the constellation your partner describes, then connect them.`,
    guide: (k, rot) => `Your chart shows the constellation and where it sits in the sky. Help your partner find its ${k} stars among many others.${rot ? ` Careful: your chart is ${['', 'turned a quarter turn clockwise: north is on the right', 'upside down: north is at the bottom', 'turned a quarter turn anticlockwise: north is on the left'][rot]}. Your partner's sky has north at the top.` : ''}`,
    wrong: 'The stars flicker, then fade. Not those.',
    count: (k) => `The constellation has ${k} stars.`,
    connect: 'Connect the stars',
    clear: 'Clear',
    chart: 'Star chart',
    note: 'Bigger dots are brighter stars. Hollow circles are a few other bright stars, to help you get your bearings. The frame is the edge of the sky.',
    north: 'N',
  },
  fr: {
    solver: (k) => `Touche les ${k} étoiles de la constellation que décrit ton partenaire, puis relie-les.`,
    guide: (k, rot) => `Ta carte montre la constellation et sa place dans le ciel. Aide ton partenaire à retrouver ses ${k} étoiles parmi beaucoup d\'autres.${rot ? ` Attention : ta carte est ${['', 'tournée d\'un quart de tour vers la droite : le nord est à droite', 'à l\'envers : le nord est en bas', 'tournée d\'un quart de tour vers la gauche : le nord est à gauche'][rot]}. Dans le ciel de ton partenaire, le nord est en haut.` : ''}`,
    wrong: 'Les étoiles clignotent, puis s\'éteignent. Pas celles-là.',
    count: (k) => `La constellation compte ${k} étoiles.`,
    connect: 'Relier les étoiles',
    clear: 'Effacer',
    chart: 'Carte du ciel',
    note: 'Les gros points sont les étoiles les plus brillantes. Les cercles vides sont quelques autres étoiles brillantes, pour te repérer. Le cadre est le bord du ciel.',
    north: 'N',
  },
};

const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

function generate(rng, level) {
  const n = [12, 16, 20][level];
  const k = [4, 5, 6][level];
  const stars = [];
  let minD2 = 13 * 13;
  let tries = 0;
  while (stars.length < n) {
    const p = { x: rng.int(7, 93), y: rng.int(7, 93), size: rng.pick([1, 1, 1, 2, 2, 3]) };
    if (stars.every((q) => dist2(p, q) >= minD2)) stars.push(p);
    else if (++tries > 400) {
      minD2 = Math.floor(minD2 * 0.85);
      tries = 0;
    }
  }

  // The constellation: a star and its nearest neighbours (stable sort, so
  // ties resolve identically everywhere).
  const center = rng.int(0, n - 1);
  const group = range(n)
    .sort((a, b) => dist2(stars[a], stars[center]) - dist2(stars[b], stars[center]))
    .slice(0, k);

  // Minimum spanning tree for the chart's lines.
  const inTree = [group[0]];
  const lines = [];
  while (inTree.length < k) {
    let best = null;
    for (const a of inTree) {
      for (const b of group) {
        if (inTree.includes(b)) continue;
        const dd = dist2(stars[a], stars[b]);
        if (!best || dd < best[2]) best = [a, b, dd];
      }
    }
    lines.push([best[0], best[1]]);
    inTree.push(best[1]);
  }

  const rot = level === 2 ? rng.int(1, 3) : 0; // quarter turns, clockwise
  return { stars, group: group.slice().sort((a, b) => a - b), lines, rot };
}

const answer = (d) => d.group;
const check = (d, sel) => sel.length === d.group.length && [...sel].sort((a, b) => a - b).every((v, i) => v === d.group[i]);

const R = [0, 1.3, 1.9, 2.7];

// A few bright stars outside the constellation, shown on the chart as
// landmarks: the biggest ones, the farthest from the constellation first.
export function landmarks(d, count = 3) {
  const near = (i) => Math.min(...d.group.map((g) => dist2(d.stars[i], d.stars[g])));
  return range(d.stars.length)
    .filter((i) => !d.group.includes(i))
    .sort((a, b) => d.stars[b].size - d.stars[a].size || near(b) - near(a) || a - b)
    .slice(0, count);
}

function rotate(p, r) {
  let { x, y } = p;
  for (let i = 0; i < r; i++) [x, y] = [100 - y, x];
  return { x, y };
}

export default {
  id: 'constellation',
  name: 'Constellation',
  flavor: [
    { en: ['The Observatory', 'The dome slides open. A brass telescope points at a sky crowded with stars.'],
      fr: ['L\'Observatoire', 'La coupole s\'ouvre. Une lunette en laiton pointe vers un ciel constellé d\'étoiles.'] },
    { en: ['The Planetarium', 'A painted ceiling of stars. Some of them look like they could be pressed…'],
      fr: ['Le Planétarium', 'Un plafond peint d\'étoiles. Certaines ont l\'air de pouvoir être enfoncées…'] },
    { en: ['The Rooftop', 'A clear night on the roof. The lock on the hatch is shaped like a star map.'],
      fr: ['Le Toit', 'Une nuit claire sur le toit. La serrure de la trappe a la forme d\'une carte du ciel.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Stars at (x, y from the top-left, 0–100): ${d.group.map((i) => `(${d.stars[i].x}, ${d.stars[i].y})`).join(' ')}`,
  check,
  solverHint: (d) => tr(T).solver(d.group.length),
  guideHint: (d) => tr(T).guide(d.group.length, d.rot),

  renderSolver(d, ctx) {
    const selected = new Set();
    const nodes = d.stars.map((p, i) => {
      const dot = s('circle', { cx: p.x, cy: p.y, r: R[p.size], class: 'star' });
      const ring = s('circle', { cx: p.x, cy: p.y, r: R[p.size] + 2.4, class: 'star-ring' });
      const hit = s('circle', { cx: p.x, cy: p.y, r: 5.5, class: 'star-hit' });
      const g = s('g', { class: 'star-g' }, ring, dot, hit);
      g.addEventListener('click', () => {
        audio.unlock();
        if (selected.has(i)) selected.delete(i);
        else selected.add(i);
        g.classList.toggle('on', selected.has(i));
        audio.click();
      });
      return g;
    });
    const svg = s('svg', { viewBox: '0 0 100 100', class: 'sky' },
      s('text', { x: 50, y: 4.5, class: 'compass', 'text-anchor': 'middle' }, 'N'),
      nodes);

    const clear = () => {
      selected.clear();
      nodes.forEach((g) => g.classList.remove('on'));
    };
    const go = h('button', {
      class: 'btn primary',
      onclick: () => {
        if (check(d, [...selected])) {
          ctx.solve();
          return;
        }
        audio.fail();
        ctx.mistake();
        shake(svg);
        ctx.toast(selected.size === d.group.length ? tr(T).wrong : tr(T).count(d.group.length));
        clear();
        cooldown(go, 2);
      },
    }, tr(T).connect);
    return h('div', { class: 'puzzle constellation' }, svg,
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: clear }, tr(T).clear), go));
  },

  renderGuide(d) {
    const pts = d.stars.map((p) => rotate(p, d.rot));
    return note(
      h('h3', {}, tr(T).chart),
      s('svg', { viewBox: '0 0 100 100', class: 'sky chart' },
        s('rect', { x: 1, y: 1, width: 98, height: 98, rx: 3, class: 'chart-frame' }),
        s('g', { transform: `rotate(${d.rot * 90} 50 50)` },
          s('text', { x: 50, y: 5, class: 'compass', 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, 'N'),
          s('path', { d: 'M50 8.6 L52.4 12.6 L47.6 12.6 Z', class: 'compass-arrow' })),
        landmarks(d).map((i) => s('circle', { cx: pts[i].x, cy: pts[i].y, r: R[d.stars[i].size] + 0.3, class: 'chart-landmark' })),
        d.lines.map(([a, b]) => s('line', { x1: pts[a].x, y1: pts[a].y, x2: pts[b].x, y2: pts[b].y, class: 'chart-line' })),
        d.group.map((i) => s('circle', { cx: pts[i].x, cy: pts[i].y, r: R[d.stars[i].size] + 0.4, class: 'star' }))),
      h('p', { class: 'small' }, tr(T).note),
    );
  },
};
