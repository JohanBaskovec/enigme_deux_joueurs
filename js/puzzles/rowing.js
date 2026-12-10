// The rowing boat (real time): one boat, two oars, one on each phone. Pull
// together to go straight, alone to turn. The solver knows the order of the
// buoy gates to row through; the guide sees the sandbanks hidden under the
// water. Both see the lake and the boat, live.
import { h, s } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { PALETTE } from '../art.js';
import { tr, colorName } from '../i18n.js';
import { needsLink, sendTo, listen } from './live.js';

const W = 100;
const H = 130;
const START = [50, 118];
const OFF = [[7, 0], [0, 7], [5, 5], [5, -5]]; // half a gate, by orientation
const GATE_COLORS = ['red', 'blue', 'green', 'yellow', 'purple'];
const PUSH = 7; // speed added by one stroke
const TURN = 1.1; // spin added by one stroke (rad/s)
const DRAG = 0.9;
const SPIN_DRAG = 3;
const COOL = 450; // ms between two strokes of the same oar
const BOAT_R = 2.6;
const SHOAL_R = 5;

const T = {
  en: {
    solver: 'You have the left oar; your partner has the right one. Row through the buoy gates in the order on your card. Your partner can see the sandbanks under the water: listen to them!',
    guide: 'You have the right oar; your partner has the left one. They know the order of the buoy gates. You can see the sandbanks under the water: steer around them, each scrape costs a mistake.',
    left: 'Pull the left oar',
    right: 'Pull the right oar',
    order: 'Gates, in order',
    next: (c) => `Next: the ${c} gate`,
    gate: (c) => `Through the ${c} gate!`,
    wrongGate: 'Not that gate yet.',
    shoal: 'Scraped a sandbank!',
    done: 'Through the last gate. Ship your oars!',
    solverNote: 'Pull together to go straight. Pull alone to turn: the left oar turns the boat to the right, the right oar to the left.',
    guideNote: 'The sandy patches are sandbanks only you can see. Pull together to go straight; alone, your oar turns the boat to the left.',
  },
  fr: {
    solver: 'Tu as la rame gauche ; ton partenaire a la droite. Passez entre les bouées dans l\'ordre indiqué sur ta carte. Ton partenaire voit les bancs de sable sous l\'eau : écoute-le !',
    guide: 'Tu as la rame droite ; ton partenaire a la gauche. Il connaît l\'ordre des portes de bouées. Toi, tu vois les bancs de sable sous l\'eau : contournez-les, chaque frottement coûte une vie.',
    left: 'Tirer la rame gauche',
    right: 'Tirer la rame droite',
    order: 'Portes, dans l\'ordre',
    next: (c) => `Prochaine : la porte ${c}`,
    gate: (c) => `Porte ${c} passée !`,
    wrongGate: 'Pas encore cette porte.',
    shoal: 'Le bateau racle un banc de sable !',
    done: 'La dernière porte est passée. Rentrez les rames !',
    solverNote: 'Ramez ensemble pour aller tout droit. Seul, on tourne : la rame gauche fait tourner le bateau vers la droite, la droite vers la gauche.',
    guideNote: 'Les taches de sable sont des bancs que toi seul vois. Ramez ensemble pour aller tout droit ; seule, ta rame fait tourner le bateau vers la gauche.',
  },
};

const LEVELS = [{ gates: 3, rocks: 2, shoals: 2 }, { gates: 4, rocks: 3, shoals: 3 }, { gates: 5, rocks: 3, shoals: 5 }];
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

function generate(rng, level) {
  const cfg = LEVELS[level];
  for (;;) {
    const gates = [];
    const rocks = [];
    const shoals = [];
    let tries = 0;
    while (gates.length < cfg.gates && tries++ < 400) {
      const c = [rng.int(16, W - 16), rng.int(14, H - 32)];
      if (d2(c, START) < 26 * 26 || gates.some((g) => d2(g.c, c) < 28 * 28)) continue;
      gates.push({ c, o: rng.int(0, 3) });
    }
    while (rocks.length < cfg.rocks && tries++ < 800) {
      const r = rng.int(3, 5);
      const c = [rng.int(8, W - 8), rng.int(8, H - 24)];
      if (d2(c, START) < 20 * 20 || gates.some((g) => d2(g.c, c) < (r + 15) ** 2) || rocks.some((o) => d2(o.c, c) < (r + o.r + 10) ** 2)) continue;
      rocks.push({ c, r });
    }
    while (shoals.length < cfg.shoals && tries++ < 1200) {
      const c = [rng.int(8, W - 8), rng.int(8, H - 22)];
      if (d2(c, START) < 20 * 20 || gates.some((g) => d2(g.c, c) < 17 * 17)
        || rocks.some((o) => d2(o.c, c) < (o.r + SHOAL_R + 9) ** 2) || shoals.some((o) => d2(o, c) < 18 * 18)) continue;
      shoals.push(c);
    }
    if (gates.length < cfg.gates || rocks.length < cfg.rocks || shoals.length < cfg.shoals) continue;
    return { gates, rocks, shoals, order: rng.shuffle(gates.map((_, i) => i)) };
  }
}

const answer = (d) => d.order.map((i) => GATE_COLORS[i]);
const check = (d, v) => Array.isArray(v) && v.join() === answer(d).join(); // rowed live, never typed

export const buoys = (g) => [[g.c[0] - OFF[g.o][0], g.c[1] - OFF[g.o][1]], [g.c[0] + OFF[g.o][0], g.c[1] + OFF[g.o][1]]];

/** Does the move p→q cross the segment a–b? */
export function crosses(p, q, a, b) {
  const side = (u, v, w) => Math.sign((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]));
  return side(p, q, a) !== side(p, q, b) && side(a, b, p) !== side(a, b, q) && side(a, b, p) !== 0;
}

/** Physics step: returns the new boat. Collisions with the shore and rocks bounce softly. */
export function step(d, b, dt) {
  const n = { ...b };
  n.a += n.w * dt;
  n.x += Math.sin(n.a) * n.v * dt;
  n.y -= Math.cos(n.a) * n.v * dt;
  n.v *= Math.exp(-DRAG * dt);
  n.w *= Math.exp(-SPIN_DRAG * dt);
  const lim = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const nx = lim(n.x, 4, W - 4);
  const ny = lim(n.y, 4, H - 4);
  if (nx !== n.x || ny !== n.y) { n.x = nx; n.y = ny; n.v *= 0.3; }
  const obstacles = [...d.rocks.map((r) => [r.c, r.r]), ...d.gates.flatMap((g) => buoys(g).map((p) => [p, 1.3]))];
  for (const [c, r] of obstacles) {
    const dx = n.x - c[0];
    const dy = n.y - c[1];
    const dist = Math.hypot(dx, dy) || 0.01;
    if (dist < r + BOAT_R) {
      n.x = c[0] + (dx / dist) * (r + BOAT_R);
      n.y = c[1] + (dy / dist) * (r + BOAT_R);
      n.v *= 0.35;
    }
  }
  return n;
}

function render(d, ctx, me) {
  const L = tr(T);
  const owner = me === 's';
  let boat = { x: START[0], y: START[1], a: 0, v: 0, w: 0 };
  let next = 0; // index into d.order
  let done = false;
  let oars = { l: 0, r: 0 }; // time of the last stroke of each oar (solver's clock)
  let immune = 0;
  const cname = (i) => colorName(GATE_COLORS[i], 'f');

  // ---- the lake ----
  const gateEls = d.gates.map((g, i) => {
    const [a, b] = buoys(g);
    const col = PALETTE[GATE_COLORS[i]];
    return s('g', { class: 'rw-gate' },
      s('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: 'rw-rope' }),
      s('circle', { cx: a[0], cy: a[1], r: 1.8, fill: col, class: 'rw-buoy' }),
      s('circle', { cx: b[0], cy: b[1], r: 1.8, fill: col, class: 'rw-buoy' }),
      s('text', { x: g.c[0], y: g.c[1] + 1.4, class: 'rw-tick', 'text-anchor': 'middle' }, '✓'));
  });
  const oarL = s('line', { x1: -2, y1: 0, x2: -8, y2: 1, class: 'rw-oar' });
  const oarR = s('line', { x1: 2, y1: 0, x2: 8, y2: 1, class: 'rw-oar' });
  const boatEl = s('g', { class: 'rw-boat' },
    oarL, oarR,
    s('path', { d: 'M0 -5 C2.6 -3 2.6 3 1.8 4.5 L-1.8 4.5 C-2.6 3 -2.6 -3 0 -5 Z', class: 'rw-hull' }),
    s('line', { x1: -1.9, y1: 0, x2: 1.9, y2: 0, class: 'rw-seat' }));
  const lake = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'rw-lake' },
    s('rect', { x: 0, y: 0, width: W, height: H, rx: 8, class: 'rw-water' }),
    owner ? null : d.shoals.map((c) => s('circle', { cx: c[0], cy: c[1], r: SHOAL_R, class: 'rw-shoal' })),
    d.rocks.map((r) => s('circle', { cx: r.c[0], cy: r.c[1], r: r.r, class: 'rw-rock' })),
    s('rect', { x: START[0] - 6, y: H - 6, width: 12, height: 6, class: 'rw-jetty' }),
    gateEls, boatEl);

  const status = h('p', { class: 'rw-status' });
  let holdUntil = 0;
  const say = (msg) => { status.textContent = msg; holdUntil = Date.now() + 2200; };
  const orderList = owner ? h('ul', { class: 'rw-order' }) : null;
  const draw = (t) => {
    boatEl.style.transform = `translate(${boat.x.toFixed(2)}px, ${boat.y.toFixed(2)}px) rotate(${(boat.a * 180 / Math.PI).toFixed(1)}deg)`;
    const pulling = (k) => t - oars[k] < 350;
    for (const [el, k] of [[oarL, 'l'], [oarR, 'r']]) {
      el.classList.toggle('pull', pulling(k));
      el.setAttribute('y2', pulling(k) ? 4 : -1.5);
    }
    const passed = d.order.slice(0, next);
    gateEls.forEach((el, i) => el.classList.toggle('passed', passed.includes(i)));
    if (orderList) {
      orderList.replaceChildren(...d.order.map((i, k) => h('li', { class: k < next ? 'done' : k === next ? 'now' : '' },
        `${k + 1}. `, h('span', { class: 'rw-swatch', style: { background: PALETTE[GATE_COLORS[i]] } }), cname(i))));
    }
    if (!done && Date.now() > holdUntil) status.textContent = !owner ? '' : L.next(cname(d.order[next]));
  };

  // ---- the boat, run by the solver's phone ----
  let clock = 0; // ms since the room opened, on the solver's phone
  const broadcast = (ev = null, extra = {}) => sendTo(ctx, { boat, next, done, oars, t: clock, ev, ...extra });
  const event = (ev, i) => {
    if (ev === 'gate') { audio.chime(700 + next * 70); say(L.gate(cname(i))); }
    else if (ev === 'shoal') { audio.fail(); say(L.shoal); }
    else if (ev === 'win') { audio.success(); status.textContent = L.done; }
  };
  const stroke = (k) => {
    if (done || clock - oars[k] < COOL || !(ctx.link && ctx.link.connected())) return;
    oars = { ...oars, [k]: clock };
    boat = { ...boat, v: Math.min(30, boat.v + PUSH), w: boat.w + (k === 'l' ? TURN : -TURN) };
    audio.click();
  };
  if (owner) {
    let last = performance.now();
    let lastSent = 0;
    const iv = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      clock += dt * 1000;
      if (done) return;
      const before = [boat.x, boat.y];
      boat = step(d, boat, dt);
      let ev = null;
      let gi = null;
      const after = [boat.x, boat.y];
      d.gates.forEach((g, i) => {
        const [a, b] = buoys(g);
        if (!crosses(before, after, a, b)) return;
        if (i === d.order[next]) {
          next++;
          ev = 'gate';
          gi = i;
          if (next === d.order.length) {
            done = true;
            ev = 'win';
            setTimeout(() => ctx.solve(), 1500);
          }
        } else if (!d.order.slice(0, next).includes(i)) say(L.wrongGate);
      });
      if (!ev && clock > immune) {
        const hit = d.shoals.find((c) => d2(c, after) < (SHOAL_R + 1) ** 2);
        if (hit) {
          ctx.mistake();
          const dx = after[0] - hit[0];
          const dy = after[1] - hit[1];
          const dist = Math.hypot(dx, dy) || 1;
          boat = { ...boat, x: hit[0] + (dx / dist) * (SHOAL_R + 4), y: hit[1] + (dy / dist) * (SHOAL_R + 4), v: 0, w: 0 };
          immune = clock + 1500;
          ev = 'shoal';
        }
      }
      if (ev) event(ev, gi);
      draw(clock);
      if (ev || now - lastSent > 70) { broadcast(ev, { gi }); lastSent = now; }
    }, 33);
    ctx.onCleanup(() => clearInterval(iv));
  }

  const btn = h('button', {
    class: `btn rw-pull ${owner ? 'left' : 'right'}`,
    onpointerdown: (e) => {
      e.preventDefault();
      audio.unlock();
      btn.classList.remove('pulled');
      void btn.offsetWidth;
      btn.classList.add('pulled');
      if (owner) stroke('l');
      else sendTo(ctx, { oar: 1 });
    },
    oncontextmenu: (e) => e.preventDefault(),
  }, owner ? `⟵ ${L.left}` : `${L.right} ⟶`);

  listen(ctx, (m) => {
    if (owner) {
      if (m.oar) stroke('r');
      if (m.sync) broadcast(done ? 'win' : null);
      return;
    }
    if (!m.boat) return;
    boat = m.boat;
    next = m.next;
    done = m.done;
    oars = m.oars;
    if (m.ev) event(m.ev, m.gi);
    draw(m.t);
  });
  const hello = () => (owner ? broadcast(done ? 'win' : null) : sendTo(ctx, { sync: 1 }));
  const offline = needsLink(ctx, hello);
  setTimeout(hello, 0);
  draw(-1000);

  return h('div', { class: `puzzle rowing${owner ? '' : ' rw-guide'}` }, offline,
    owner ? h('div', { class: 'rw-card' }, h('b', {}, L.order), orderList) : null,
    lake, status, btn,
    note(h('p', { class: 'small' }, owner ? L.solverNote : L.guideNote)));
}

export default {
  id: 'rowing',
  name: 'The rowing boat',
  realtime: true,
  flavor: [
    { en: ['The Boathouse', 'A little wooden boat bobs at the jetty. Two oars, two benches, one lake full of buoys.'],
      fr: ['Le Hangar à bateaux', 'Une petite barque danse au ponton. Deux rames, deux bancs, et un lac plein de bouées.'] },
    { en: ['The Lily Pond', 'Water lilies, dragonflies, and a regatta course laid out with coloured buoys.'],
      fr: ['L\'Étang aux nénuphars', 'Des nénuphars, des libellules, et un parcours de régate tracé avec des bouées colorées.'] },
    { en: ['The Lake at Dawn', 'Mist on the water. Somewhere under the surface, the sand comes up very close.'],
      fr: ['Le Lac à l\'aube', 'De la brume sur l\'eau. Quelque part sous la surface, le sable remonte tout près.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Gates in order: ${answer(d).join(', ')}`,
  check,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,
  renderSolver: (d, ctx) => render(d, ctx, 's'),
  renderGuide: (d, ctx) => render(d, ctx, 'g'),
};
