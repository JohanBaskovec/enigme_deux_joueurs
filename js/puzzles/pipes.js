// The waterworks: the solver has a row of valves and knows which outlets must
// get water and which must stay dry; the guide has the map of the pipes under
// the floor. Opening everything floods something, so they must plan together.
import { h, s, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import { shapeSvg, shapeAt } from '../art.js';
import * as audio from '../audio.js';
import { tr, shapeName } from '../i18n.js';
import { range } from '../rng.js';

const T = {
  en: {
    solver: 'Some outlets need water and others must stay dry. Your partner has the map of the pipes under the floor. Choose which valves to open, then open the main tap.',
    guide: 'You have the map of the pipes. Water flows from the tank through every open valve (plain pipes are always open). Your partner has the valves and knows which outlets need water.',
    outlets: 'The outlets',
    wet: 'needs water',
    dry: 'must stay dry',
    valves: 'The valves (tap to open or close)',
    open: 'open',
    closed: 'shut',
    go: 'Open the main tap',
    floods: (sym) => `Water gushes out of the ${sym} outlet! Mop up and try again.`,
    stays: (sym) => `The ${sym} outlet stays dry.`,
    map: 'Pipe map',
    note: 'The drop is the tank. Lettered circles are valves; your partner decides which are open.',
  },
  fr: {
    solver: 'Certaines sorties doivent recevoir de l\'eau et d\'autres rester sèches. Ton partenaire a le plan des tuyaux sous le plancher. Choisis les vannes à ouvrir, puis ouvre le robinet principal.',
    guide: 'Tu as le plan des tuyaux. L\'eau part du réservoir et passe par toutes les vannes ouvertes (les tuyaux simples sont toujours ouverts). Ton partenaire a les vannes et sait quelles sorties doivent recevoir de l\'eau.',
    outlets: 'Les sorties',
    wet: 'doit recevoir de l\'eau',
    dry: 'doit rester sèche',
    valves: 'Les vannes (touche pour ouvrir ou fermer)',
    open: 'ouverte',
    closed: 'fermée',
    go: 'Ouvrir le robinet principal',
    floods: (sym) => `L'eau jaillit de la sortie ${sym} ! On éponge et on recommence.`,
    stays: (sym) => `La sortie ${sym} reste sèche.`,
    map: 'Plan des tuyaux',
    note: 'La goutte est le réservoir. Les cercles avec une lettre sont des vannes ; ton partenaire décide lesquelles sont ouvertes.',
  },
};

const SYMS = ['star', 'heart', 'moon', 'diamond', 'triangle'];
const SYM_COLOR = { star: 'yellow', heart: 'pink', moon: 'purple', diamond: 'green', triangle: 'orange' };
const LETTERS = 'ABCDEFGH';

/** Nodes reached from the tank with the valves in `mask` open. */
function reach(d, mask) {
  const seen = new Set([d.src]);
  const stack = [d.src];
  while (stack.length) {
    const a = stack.pop();
    d.edges.forEach(([u, v], i) => {
      const vi = d.valves.indexOf(i);
      if (vi >= 0 && !(mask & (1 << vi))) return;
      const b = u === a ? v : v === a ? u : -1;
      if (b >= 0 && !seen.has(b)) {
        seen.add(b);
        stack.push(b);
      }
    });
  }
  return seen;
}

const ok = (d, mask) => {
  const wet = reach(d, mask);
  return d.outlets.every((o) => wet.has(o.node) === o.wet);
};

function generate(rng, level) {
  const [W, H] = [[3, 3], [4, 3], [4, 4]][level];
  const nValves = [4, 6, 8][level];
  const nOut = [3, 4, 5][level];
  const nWet = [1, 2, 2][level];
  const extra = [1, 2, 3][level];
  const N = W * H;
  const cand = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (x < W - 1) cand.push([y * W + x, y * W + x + 1]);
      if (y < H - 1) cand.push([y * W + x, (y + 1) * W + x]);
    }
  }
  let d = null;
  for (let tries = 0; tries < 2000; tries++) {
    const src = rng.int(0, W - 1); // the tank sits on the top row
    // A random spanning tree (randomized DFS), plus a few extra pipes.
    const inTree = new Set([src]);
    const edges = [];
    const stack = [src];
    while (stack.length) {
      const a = stack[stack.length - 1];
      const next = rng.shuffle(cand.filter(([u, v]) => (u === a && !inTree.has(v)) || (v === a && !inTree.has(u))));
      if (!next.length) {
        stack.pop();
        continue;
      }
      const [u, v] = next[0];
      const b = u === a ? v : u;
      edges.push([u, v]);
      inTree.add(b);
      stack.push(b);
    }
    const rest = cand.filter(([u, v]) => !edges.some(([p, q]) => p === u && q === v));
    edges.push(...rng.sample(rest, extra));
    // Valves, lettered in reading order of their position.
    const mid = (i) => {
      const [u, v] = edges[i];
      return (Math.floor(u / W) + Math.floor(v / W)) * 100 + (u % W) + (v % W);
    };
    const valves = rng.sample(range(edges.length), nValves).sort((a, b) => mid(a) - mid(b));
    const syms = rng.sample(SYMS, nOut);
    const outlets = rng.sample(range(N).filter((i) => i !== src), nOut)
      .map((node, i) => ({ node, sym: syms[i], wet: i < nWet }));
    d = { W, H, src, edges, valves, outlets };
    // Solvable, but not by opening everything or by luck.
    let sols = 0;
    for (let m = 0; m < 1 << nValves; m++) if (ok(d, m)) sols++;
    if (sols >= 1 && sols <= (1 << nValves) / 12 && !ok(d, 0) && !ok(d, (1 << nValves) - 1)) break;
  }
  return d;
}

function answer(d) {
  for (let m = 0; m < 1 << d.valves.length; m++) if (ok(d, m)) return m;
  return -1;
}
const check = ok;

const C = 34;
const pos = (d, node) => [(node % d.W) * C + C / 2 + 8, Math.floor(node / d.W) * C + C / 2 + 8];

export default {
  id: 'pipes',
  name: 'The waterworks',
  flavor: [
    { en: ['The Boiler Room', 'Pipes rattle in the walls. A row of brass valves waits by the door.'],
      fr: ['La Chaufferie', 'Les tuyaux cliquettent dans les murs. Une rangée de vannes en laiton attend près de la porte.'] },
    { en: ['The Bathhouse', 'Dry fountains, empty basins. The door only opens when the right ones flow.'],
      fr: ['Les Bains', 'Des fontaines à sec, des bassins vides. La porte ne s\'ouvre que si les bons coulent.'] },
    { en: ['The Water Garden', 'Stone frogs and fish wait by the ponds. Some of them guard the exit.'],
      fr: ['Le Jardin d\'eau', 'Des grenouilles et des poissons de pierre attendent près des bassins. Certains gardent la sortie.'] },
  ],
  generate,
  answer,
  answerText: (d) => { const m = answer(d); return `Open ${d.valves.map((_, i) => LETTERS[i]).filter((_, i) => m & (1 << i)).join(', ')}; keep the rest shut (other answers may work).`; },
  check,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    const L = tr(T);
    let mask = 0;
    const outlets = h('ul', { class: 'outlet-list' }, d.outlets.map((o) => h('li', {},
      shapeSvg(o.sym, SYM_COLOR[o.sym], { size: 28 }),
      h('span', { class: o.wet ? 'wet' : 'dry' }, o.wet ? `💧 ${L.wet}` : `🚫 ${L.dry}`))));
    const valves = d.valves.map((_, i) => {
      const label = h('small', {}, L.closed);
      const b = h('button', { class: 'valve' }, h('span', { class: 'valve-wheel' }, LETTERS[i]), label);
      b.addEventListener('click', () => {
        audio.unlock();
        audio.click();
        mask ^= 1 << i;
        const open = !!(mask & (1 << i));
        b.classList.toggle('open', open);
        label.textContent = open ? L.open : L.closed;
      });
      return b;
    });
    const box = h('div', { class: 'valve-row' }, valves);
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
        const wet = reach(d, mask);
        const bad = d.outlets.find((o) => !o.wet && wet.has(o.node)) || d.outlets.find((o) => o.wet && !wet.has(o.node));
        ctx.toast(bad.wet ? L.stays(shapeName(bad.sym)) : L.floods(shapeName(bad.sym)));
        cooldown(go, 3);
      },
    }, L.go);
    return h('div', { class: 'puzzle pipes' },
      h('h3', {}, L.outlets), outlets,
      h('h3', {}, L.valves), box, go);
  },

  renderGuide(d) {
    const L = tr(T);
    const w = d.W * C + 16;
    const hh = d.H * C + 16;
    const svg = s('svg', { viewBox: `0 0 ${w} ${hh}`, class: 'pipe-map' });
    d.edges.forEach(([u, v]) => {
      const [x1, y1] = pos(d, u);
      const [x2, y2] = pos(d, v);
      svg.append(s('line', { x1, y1, x2, y2, class: 'pipe' }));
    });
    range(d.W * d.H).forEach((n) => {
      const [x, y] = pos(d, n);
      svg.append(s('circle', { cx: x, cy: y, r: 2.6, class: 'pipe-joint' }));
    });
    d.valves.forEach((ei, i) => {
      const [u, v] = d.edges[ei];
      const [x1, y1] = pos(d, u);
      const [x2, y2] = pos(d, v);
      const x = (x1 + x2) / 2;
      const y = (y1 + y2) / 2;
      svg.append(s('g', { class: 'pipe-valve' },
        s('circle', { cx: x, cy: y, r: 6.5 }),
        s('text', { x, y: y + 2.6, 'text-anchor': 'middle' }, LETTERS[i])));
    });
    const [tx, ty] = pos(d, d.src);
    svg.append(s('path', { d: `M${tx} ${ty - 10} C${tx + 9} ${ty + 1} ${tx + 7} ${ty + 8} ${tx} ${ty + 8} C${tx - 7} ${ty + 8} ${tx - 9} ${ty + 1} ${tx} ${ty - 10} Z`, class: 'pipe-tank' }));
    d.outlets.forEach((o) => {
      const [x, y] = pos(d, o.node);
      svg.append(s('circle', { cx: x, cy: y, r: 9, class: 'pipe-outlet' }));
      svg.append(shapeAt(o.sym, SYM_COLOR[o.sym], x, y, 13, { stroke: '#0006', 'stroke-width': 5 }));
    });
    return note(h('h3', {}, L.map), svg, h('p', { class: 'small' }, L.note));
  },
};
