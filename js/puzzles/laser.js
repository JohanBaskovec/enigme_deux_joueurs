// The crystal beam: the solver places a few mirrors to bend a beam of light
// across a room; only the guide can see where the crystals are, and the beam
// must pass through every one of them.
import { h, s, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import { shapeAt } from '../art.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { range } from '../rng.js';

const T = {
  en: {
    solver: (k) => `A beam of light crosses the room. Hidden crystals must all be lit, but only your partner can see them. Tap a square to place a mirror (tap again to turn it, then to remove it). You have ${k} mirrors.`,
    guide: (k) => `You can see the hidden crystals. Your partner sees the beam and has ${k} mirrors to bend it. Guide them until the beam passes through every crystal.`,
    left: (k) => `Mirrors left: ${k}`,
    none: 'No mirrors left: remove one first.',
    go: 'Light the crystals',
    lit: (a, b) => (a === 0 ? 'None of the crystals glow.' : `Only ${a} of the ${b} crystals ${a === 1 ? 'glows' : 'glow'}.`),
    room: 'The room',
    note: 'The arrow is where the beam comes in. Dark squares are pillars: they stop the beam. Crystals don\'t.',
  },
  fr: {
    solver: (k) => `Un rayon de lumière traverse la pièce. Des cristaux cachés doivent tous être éclairés, mais seul ton partenaire les voit. Touche une case pour poser un miroir (touche encore pour le tourner, puis pour l'enlever). Tu as ${k} miroirs.`,
    guide: (k) => `Tu vois les cristaux cachés. Ton partenaire voit le rayon et a ${k} miroirs pour le dévier. Guide-le jusqu'à ce que le rayon traverse tous les cristaux.`,
    left: (k) => `Miroirs restants : ${k}`,
    none: 'Plus de miroirs : enlèves-en un d\'abord.',
    go: 'Allumer les cristaux',
    lit: (a, b) => (a === 0 ? 'Aucun cristal ne brille.' : a === 1 ? `Un seul cristal sur ${b} brille.` : `Seulement ${a} cristaux sur ${b} brillent.`),
    room: 'La pièce',
    note: 'La flèche montre d\'où vient le rayon. Les cases sombres sont des piliers : ils arrêtent le rayon. Les cristaux, non.',
  },
};

const ROWS = 'ABCDEF';
const STEP = { R: [1, 0], L: [-1, 0], U: [0, -1], D: [0, 1] };
const BOUNCE = {
  '/': { R: 'U', U: 'R', L: 'D', D: 'L' },
  '\\': { R: 'D', D: 'R', L: 'U', U: 'L' },
};

/** Cells the beam passes through, given mirrors { cell: '/' | '\\' }. */
function trace(d, mirrors) {
  let { x, y, dir } = d.start;
  const cells = [];
  const seen = new Set();
  while (x >= 0 && y >= 0 && x < d.n && y < d.n) {
    const c = y * d.n + x;
    if (d.pillars.includes(c)) break;
    const key = `${c}${dir}`;
    if (seen.has(key)) break;
    seen.add(key);
    cells.push(c);
    if (mirrors[c]) dir = BOUNCE[mirrors[c]][dir];
    x += STEP[dir][0];
    y += STEP[dir][1];
  }
  return { cells, dir };
}

function generate(rng, level) {
  const n = [5, 6, 6][level];
  const turns = [2, 3, 4][level];
  const nGems = [2, 3, 4][level];
  const nPillars = [2, 3, 5][level];
  for (let tries = 0; ; tries++) {
    const side = rng.pick(['L', 'R', 'U', 'D']);
    const k = rng.int(0, n - 1);
    const start = {
      L: { x: 0, y: k, dir: 'R' }, R: { x: n - 1, y: k, dir: 'L' },
      U: { x: k, y: 0, dir: 'D' }, D: { x: k, y: n - 1, dir: 'U' },
    }[side];
    // Walk: go straight a few squares, place a mirror, turn; repeat.
    let { x, y, dir } = start;
    const visited = new Set();
    const mirrors = {};
    const segments = [[]];
    let okPath = true;
    for (let t = 0; t <= turns && okPath; t++) {
      const room = [];
      let cx = x;
      let cy = y;
      while (cx >= 0 && cy >= 0 && cx < n && cy < n && !visited.has(cy * n + cx)) {
        room.push([cx, cy]);
        cx += STEP[dir][0];
        cy += STEP[dir][1];
      }
      if (!room.length) { okPath = false; break; }
      if (t === turns) {
        room.forEach(([px, py]) => { visited.add(py * n + px); segments[t].push(py * n + px); });
        break;
      }
      const len = rng.int(1, room.length);
      room.slice(0, len).forEach(([px, py]) => { visited.add(py * n + px); segments[t].push(py * n + px); });
      const [mx, my] = room[len - 1];
      const m = rng.pick(['/', '\\']);
      mirrors[my * n + mx] = m;
      dir = BOUNCE[m][dir];
      x = mx + STEP[dir][0];
      y = my + STEP[dir][1];
      segments.push([]);
      if (x < 0 || y < 0 || x >= n || y >= n || visited.has(y * n + x)) okPath = false;
    }
    if (!okPath || segments[turns].length < 2) continue;
    // Crystals: one on the last stretch, the rest anywhere off the mirrors.
    const free = (seg) => seg.filter((c) => !mirrors[c]);
    const last = free(segments[turns]);
    const others = free(segments.slice(0, turns).flat());
    if (!last.length || others.length < nGems - 1) continue;
    const gems = [rng.pick(last), ...rng.sample(others, nGems - 1)].sort((a, b) => a - b);
    const pillars = rng.sample(range(n * n).filter((c) => !visited.has(c)), nPillars).sort((a, b) => a - b);
    const d = { n, start, pillars, gems, budget: turns, sol: mirrors };
    const straight = trace(d, {}).cells;
    if (gems.every((g) => straight.includes(g))) continue;
    if (!check(d, mirrors)) continue;
    return d;
  }
}

export { trace as _trace };

const answer = (d) => d.sol;
function check(d, mirrors) {
  const placed = Object.keys(mirrors).map(Number);
  if (placed.length > d.budget || placed.some((c) => d.pillars.includes(c))) return false;
  const lit = trace(d, mirrors).cells;
  return d.gems.every((g) => lit.includes(g));
}

const C = 10;
const M = 7; // margin for labels and the emitter

function room(d) {
  const size = d.n * C;
  const svg = s('svg', { viewBox: `${-M} ${-M} ${size + 2 * M} ${size + 2 * M}`, class: 'laser-room' });
  range(d.n).forEach((i) => {
    svg.append(s('text', { x: -M / 2 - 0.5, y: i * C + C / 2 + 1.4, class: 'laser-label', 'text-anchor': 'middle' }, ROWS[i]));
    svg.append(s('text', { x: i * C + C / 2, y: -M / 2 + 1, class: 'laser-label', 'text-anchor': 'middle' }, String(i + 1)));
  });
  const cells = range(d.n * d.n).map((c) => {
    const r = s('rect', {
      x: (c % d.n) * C + 0.4, y: Math.floor(c / d.n) * C + 0.4, width: C - 0.8, height: C - 0.8, rx: 1,
      class: d.pillars.includes(c) ? 'laser-pillar' : 'laser-cell',
    });
    svg.append(r);
    return r;
  });
  // Emitter: an arrow just outside the wall, pointing in.
  const { x, y, dir } = d.start;
  const cx = x * C + C / 2 - STEP[dir][0] * (C / 2 + 2.5);
  const cy = y * C + C / 2 - STEP[dir][1] * (C / 2 + 2.5);
  const rot = { R: 0, D: 90, L: 180, U: 270 }[dir];
  svg.append(s('path', { d: 'M-2.2 -2.4 L2.4 0 L-2.2 2.4 Z', class: 'laser-emitter', transform: `translate(${cx} ${cy}) rotate(${rot})` }));
  return { svg, cells };
}

export default {
  id: 'laser',
  name: 'The crystal beam',
  flavor: [
    { en: ['The Crystal Cellar', 'Dusty crystals sleep in the dark. A thin beam of light slips through a crack in the wall.'],
      fr: ['La Cave aux cristaux', 'Des cristaux poussiéreux dorment dans le noir. Un fin rayon de lumière passe par une fente du mur.'] },
    { en: ['The Hall of Mirrors', 'Hand mirrors are stacked by the door. Somewhere in the room, crystals wait to be woken.'],
      fr: ['La Galerie des glaces', 'Des miroirs à main sont empilés près de la porte. Quelque part dans la pièce, des cristaux attendent d\'être réveillés.'] },
    { en: ['The Jewel Vault', 'A sunbeam falls through a keyhole. The vault opens when every jewel shines.'],
      fr: ['La Salle des joyaux', 'Un rayon de soleil passe par une serrure. La salle s\'ouvre quand tous les joyaux brillent.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Mirrors: ${Object.entries(d.sol).map(([c, m]) => `${ROWS[Math.floor(c / d.n)]}${(c % d.n) + 1} ${m}`).join(', ')} (other answers may work)`,
  check,
  solverHint: (d) => tr(T).solver(d.budget),
  guideHint: (d) => tr(T).guide(d.budget),

  renderSolver(d, ctx) {
    const L = tr(T);
    const { svg, cells } = room(d);
    const mirrors = {};
    const layer = s('g', {});
    const beam = s('polyline', { class: 'laser-beam' });
    svg.append(beam, layer);
    const counter = h('p', { class: 'small center' });
    const draw = () => {
      layer.replaceChildren(...Object.entries(mirrors).map(([c, m]) => {
        const x = (c % d.n) * C;
        const y = Math.floor(c / d.n) * C;
        return m === '/'
          ? s('line', { x1: x + 1.6, y1: y + C - 1.6, x2: x + C - 1.6, y2: y + 1.6, class: 'laser-mirror' })
          : s('line', { x1: x + 1.6, y1: y + 1.6, x2: x + C - 1.6, y2: y + C - 1.6, class: 'laser-mirror' });
      }));
      const { cells: path, dir } = trace(d, mirrors);
      const { x, y, dir: d0 } = d.start;
      const pts = [[x * C + C / 2 - STEP[d0][0] * (C / 2 + 1), y * C + C / 2 - STEP[d0][1] * (C / 2 + 1)]];
      path.forEach((c) => pts.push([(c % d.n) * C + C / 2, Math.floor(c / d.n) * C + C / 2]));
      const lastC = path[path.length - 1];
      if (lastC !== undefined) pts.push([(lastC % d.n) * C + C / 2 + STEP[dir][0] * C / 2, Math.floor(lastC / d.n) * C + C / 2 + STEP[dir][1] * C / 2]);
      beam.setAttribute('points', pts.map((p) => p.join(',')).join(' '));
      counter.textContent = L.left(d.budget - Object.keys(mirrors).length);
    };
    cells.forEach((r, c) => {
      if (d.pillars.includes(c)) return;
      r.addEventListener('click', () => {
        audio.unlock();
        audio.click();
        if (!mirrors[c]) {
          if (Object.keys(mirrors).length >= d.budget) {
            ctx.toast(L.none);
            return;
          }
          mirrors[c] = '/';
        } else if (mirrors[c] === '/') mirrors[c] = '\\';
        else delete mirrors[c];
        draw();
      });
    });
    draw();
    const go = h('button', {
      class: 'btn primary',
      onclick: () => {
        if (check(d, mirrors)) {
          ctx.solve();
          return;
        }
        audio.fail();
        ctx.mistake();
        shake(svg);
        const lit = trace(d, mirrors).cells;
        ctx.toast(L.lit(d.gems.filter((g) => lit.includes(g)).length, d.gems.length));
        cooldown(go, 3);
      },
    }, L.go);
    return h('div', { class: 'puzzle laser' }, svg, counter, go);
  },

  renderGuide(d) {
    const L = tr(T);
    const { svg } = room(d);
    d.gems.forEach((c) => svg.append(shapeAt('diamond', '#7fe3f0', (c % d.n) * C + C / 2, Math.floor(c / d.n) * C + C / 2, 7, { stroke: '#2a7f8c', 'stroke-width': 6 })));
    return note(h('h3', {}, L.room), svg, h('p', { class: 'small' }, L.note));
  },
};
