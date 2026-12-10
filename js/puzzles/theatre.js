// The shadow theatre (real time, connected phones only): the solver holds a
// few cut-out plates in front of a lamp and can turn each one a quarter turn
// at a time. Only the guide sees the shadow they cast together on the
// screen, live, and the outline the director wants. The solver's phone
// holds the plates.
import { h, s } from '../ui.js';
import { note } from '../widgets.js';
import { PALETTE } from '../art.js';
import * as audio from '../audio.js';
import { range } from '../rng.js';
import { tr } from '../i18n.js';
import { needsLink, sendTo, listen } from './live.js';

const PLATE_COLORS = ['red', 'blue', 'green', 'purple'];

const T = {
  en: {
    solver: 'You hold the cut-out plates in front of the lamp. Turn them a quarter turn at a time. Your partner sees the shadow they cast together, live, and the outline it must fill exactly.',
    guide: 'You see the shadow on the screen, live, and the outline it must fill exactly. Your partner holds the cut-out plates (you can\'t see them) and turns them. Tell them what\'s wrong!',
    plates: 'Your cut-out plates',
    turn: '↻ Turn',
    plate: (i) => ['Red plate', 'Blue plate', 'Green plate', 'Purple plate'][i],
    plateNote: 'All the plates are stacked in front of the same lamp, so their shadows overlap on the screen. Only your partner sees it.',
    screen: 'The screen',
    screenNote: 'The dark squares are the shadow; the dotted outline is what the director wants. Every square inside the outline must be dark, and nothing outside.',
    match: 'Perfect! The shadow fits the outline.',
    waiting: 'Waiting for your partner\'s plates…',
  },
  fr: {
    solver: 'Tu tiens les plaques découpées devant la lampe. Tourne-les d\'un quart de tour à la fois. Ton partenaire voit l\'ombre qu\'elles projettent ensemble, en direct, et le contour qu\'elle doit remplir exactement.',
    guide: 'Tu vois l\'ombre sur l\'écran, en direct, et le contour qu\'elle doit remplir exactement. Ton partenaire tient les plaques découpées (tu ne les vois pas) et les tourne. Dis-lui ce qui ne va pas !',
    plates: 'Tes plaques découpées',
    turn: '↻ Tourner',
    plate: (i) => ['Plaque rouge', 'Plaque bleue', 'Plaque verte', 'Plaque violette'][i],
    plateNote: 'Toutes les plaques sont empilées devant la même lampe : leurs ombres se superposent sur l\'écran. Seul ton partenaire le voit.',
    screen: 'L\'écran',
    screenNote: 'Les cases sombres sont l\'ombre ; le contour pointillé, c\'est ce que veut le metteur en scène. Toutes les cases dans le contour doivent être sombres, et rien en dehors.',
    match: 'Parfait ! L\'ombre remplit le contour.',
    waiting: 'En attente des plaques de ton partenaire…',
  },
};

/** A plate's cells after r quarter turns clockwise. */
export function turned(g, cells, r) {
  let out = cells;
  for (let k = 0; k < r; k++) out = out.map((c) => (c % g) * g + (g - 1 - Math.floor(c / g)));
  return out;
}

export function shadow(d, rots) {
  const set = new Set();
  d.plates.forEach((cells, i) => turned(d.g, cells, rots[i]).forEach((c) => set.add(c)));
  return set;
}

const same = (a, b) => a.size === b.size && [...a].every((c) => b.has(c));
const key = (cells) => [...cells].sort((x, y) => x - y).join(',');

function blob(rng, g, n) {
  const cells = [rng.int(0, g * g - 1)];
  while (cells.length < n) {
    const c = rng.pick(cells);
    const x = (c % g) + rng.pick([-1, 0, 1, 0]);
    const y = Math.floor(c / g) + rng.pick([0, -1, 0, 1]);
    const nc = y * g + x;
    if (x >= 0 && y >= 0 && x < g && y < g && Math.abs((c % g) - x) + Math.abs(Math.floor(c / g) - y) === 1 && !cells.includes(nc)) cells.push(nc);
  }
  return cells.sort((a, b) => a - b);
}

function generate(rng, level) {
  const g = [5, 5, 6][level];
  const n = [2, 3, 4][level];
  for (;;) {
    const plates = range(n).map(() => blob(rng, g, rng.int(4, 5)));
    // Every turn of a plate must look different.
    if (plates.some((p) => new Set(range(4).map((r) => key(turned(g, p, r)))).size < 4)) continue;
    const d = { g, plates, target: range(n).map(() => rng.int(0, 3)), start: [] };
    d.start = d.target.map((r) => (r + rng.int(1, 3)) % 4);
    const goal = shadow(d, d.target);
    if (goal.size < g * 2 || same(shadow(d, d.start), goal)) continue;
    // Every plate matters: turning any one of them alone spoils the shadow.
    const matters = range(n).every((i) => [1, 2, 3].every((k) => {
      const rots = [...d.target];
      rots[i] = (rots[i] + k) % 4;
      return !same(shadow(d, rots), goal);
    }));
    if (!matters) continue;
    return d;
  }
}

const answer = (d) => [...d.target];
const check = (d, rots) => same(shadow(d, rots), shadow(d, d.target));

const C = 10;

function grid(g, cls) {
  const size = g * C;
  return s('svg', { viewBox: `-1 -1 ${size + 2} ${size + 2}`, class: cls },
    ...range(g * g).map((c) => s('rect', { x: (c % g) * C, y: Math.floor(c / g) * C, width: C, height: C, class: 'th-cell' })));
}

export default {
  id: 'theatre',
  name: 'The shadow theatre',
  realtime: true,
  flavor: [
    { en: ['The Puppet Theatre', 'A paper screen, a lamp, and a box of cut-out plates. The show can\'t start until the shadow is right.'],
      fr: ['Le Théâtre de marionnettes', 'Un écran de papier, une lampe et une boîte de plaques découpées. Le spectacle ne commence pas tant que l\'ombre n\'est pas juste.'] },
    { en: ['The Magic Lantern Room', 'Stained glass slides on a brass stand, and a white sheet on the far wall.'],
      fr: ['La Salle de la lanterne magique', 'Des plaques de verre sur un support de laiton, et un drap blanc sur le mur du fond.'] },
    { en: ['The Shadow Lab', 'An inventor\'s bench: cut-out tin plates, a strong lamp, and chalk outlines on the wall.'],
      fr: ['Le Labo des ombres', 'L\'établi d\'un inventeur : des plaques de fer-blanc découpées, une lampe puissante et des contours à la craie au mur.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Quarter turns from the start: ${d.target.map((r, i) => `${['red', 'blue', 'green', 'purple'][i]} ${(r - d.start[i] + 4) % 4}`).join(', ')}`,
  check,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    const L = tr(T);
    const rots = [...d.start];
    let done = false;
    const status = h('p', { class: 'th-status' });
    const half = (d.g * C) / 2;
    const broadcast = (ev = null) => sendTo(ctx, { rots, ev });
    const cards = d.plates.map((cells, i) => {
      const svg = grid(d.g, 'th-plate');
      const group = s('g', { class: 'th-turn' },
        s('rect', { x: 0, y: 0, width: half * 2, height: half * 2, fill: 'transparent' }),
        ...cells.map((c) => s('rect', { x: (c % d.g) * C + 0.6, y: Math.floor(c / d.g) * C + 0.6, width: C - 1.2, height: C - 1.2, rx: 1.5, fill: PALETTE[PLATE_COLORS[i]] })));
      svg.append(group);
      let spins = rots[i];
      group.style.transform = `rotate(${spins * 90}deg)`;
      const btn = h('button', { class: 'btn', onclick: () => {
        if (done) return;
        audio.unlock();
        audio.click();
        rots[i] = (rots[i] + 1) % 4;
        spins++;
        group.style.transform = `rotate(${spins * 90}deg)`;
        if (check(d, rots)) {
          done = true;
          audio.success();
          status.textContent = L.match;
          broadcast('win');
          setTimeout(() => ctx.solve(), 1200);
        } else broadcast();
      } }, L.turn);
      return h('div', { class: 'th-card' }, h('small', {}, L.plate(i)), svg, btn);
    });
    listen(ctx, (m) => { if (m.sync) broadcast(done ? 'win' : null); });
    const offline = needsLink(ctx, () => broadcast());
    setTimeout(() => broadcast(), 0);
    return h('div', { class: 'puzzle theatre' }, offline, h('h3', {}, L.plates),
      h('div', { class: 'th-cards' }, cards), status, h('p', { class: 'small center' }, L.plateNote));
  },

  renderGuide(d, ctx) {
    const L = tr(T);
    const goal = shadow(d, d.target);
    const svg = grid(d.g, 'th-screen');
    const cells = [...svg.querySelectorAll('.th-cell')];
    // The outline: an edge wherever a goal square meets a non-goal square.
    const edges = [];
    goal.forEach((c) => {
      const x = (c % d.g) * C;
      const y = Math.floor(c / d.g) * C;
      const out = (dx, dy) => {
        const nx = (c % d.g) + dx;
        const ny = Math.floor(c / d.g) + dy;
        return nx < 0 || ny < 0 || nx >= d.g || ny >= d.g || !goal.has(ny * d.g + nx);
      };
      if (out(0, -1)) edges.push(`M${x} ${y}h${C}`);
      if (out(0, 1)) edges.push(`M${x} ${y + C}h${C}`);
      if (out(-1, 0)) edges.push(`M${x} ${y}v${C}`);
      if (out(1, 0)) edges.push(`M${x + C} ${y}v${C}`);
    });
    svg.append(s('path', { d: edges.join(''), class: 'th-outline' }));
    const status = h('p', { class: 'th-status' }, L.waiting);
    const paint = (rots) => {
      const sh = shadow(d, rots);
      cells.forEach((el, c) => el.classList.toggle('dark', sh.has(c)));
    };
    paint(d.start);
    listen(ctx, (m) => {
      if (!m.rots) return;
      paint(m.rots);
      status.textContent = m.ev === 'win' ? L.match : '';
      if (m.ev === 'win') audio.success();
    });
    const offline = needsLink(ctx, () => sendTo(ctx, { sync: 1 }));
    setTimeout(() => sendTo(ctx, { sync: 1 }), 0);
    return h('div', { class: 'puzzle theatre' }, offline,
      note(h('h3', {}, L.screen), h('div', { class: 'th-lamp' }, svg), status, h('p', { class: 'small' }, L.screenNote)));
  },
};
