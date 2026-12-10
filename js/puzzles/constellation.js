// Constellation: the solver sees a sky full of stars; the guide has a chart
// showing only the constellation (possibly turned) and where it sits.
import { h, s, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import * as audio from '../audio.js';
import { range } from '../rng.js';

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

function rotate(p, r) {
  let { x, y } = p;
  for (let i = 0; i < r; i++) [x, y] = [100 - y, x];
  return { x, y };
}

export default {
  id: 'constellation',
  name: 'Constellation',
  flavor: [
    { room: 'The Observatory', text: 'The dome slides open. A brass telescope points at a sky crowded with stars.' },
    { room: 'The Planetarium', text: 'A painted ceiling of stars. Some of them look like they could be pressed…' },
    { room: 'The Rooftop', text: 'A clear night on the roof. The lock on the hatch is shaped like a star map.' },
  ],
  generate,
  answer,
  check,
  solverHint: (d) => `Tap the ${d.group.length} stars that form the constellation your partner describes, then connect them.`,
  guideHint: (d) => `Your chart shows the constellation and where it sits in the sky. Help your partner find its ${d.group.length} stars among many others.${d.rot ? ' Careful: your chart is turned. The N shows which way is north on it.' : ''}`,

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
        shake(svg);
        ctx.toast(selected.size === d.group.length ? 'The stars flicker, then fade. Not those.' : `The constellation has ${d.group.length} stars.`);
        clear();
        cooldown(go, 2);
      },
    }, 'Connect the stars');
    return h('div', { class: 'puzzle constellation' }, svg,
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: clear }, 'Clear'), go));
  },

  renderGuide(d) {
    const pts = d.stars.map((p) => rotate(p, d.rot));
    const north = rotate({ x: 50, y: 4.5 }, d.rot);
    return note(
      h('h3', {}, 'Star chart'),
      s('svg', { viewBox: '0 0 100 100', class: 'sky chart' },
        s('rect', { x: 1, y: 1, width: 98, height: 98, rx: 3, class: 'chart-frame' }),
        s('text', {
          x: north.x, y: north.y, class: 'compass', 'text-anchor': 'middle', 'dominant-baseline': 'middle',
          transform: `rotate(${d.rot * 90} ${north.x} ${north.y})`,
        }, 'N'),
        d.lines.map(([a, b]) => s('line', { x1: pts[a].x, y1: pts[a].y, x2: pts[b].x, y2: pts[b].y, class: 'chart-line' })),
        d.group.map((i) => s('circle', { cx: pts[i].x, cy: pts[i].y, r: R[d.stars[i].size] + 0.4, class: 'star' }))),
      h('p', { class: 'small' }, 'Bigger dots are brighter stars. The frame is the edge of the sky.'),
    );
  },
};
