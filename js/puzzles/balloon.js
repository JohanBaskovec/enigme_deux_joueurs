// The hot-air balloon (real time): each layer of air blows a different way.
// The solver sees the countryside from above and works the vent (down one
// layer); the guide has the wind chart (which way each layer blows) and works
// the burner (up one layer). Together they ride the winds to the landing
// field, flying over the cottage first on harder rooms.
import { h, s, shake } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { needsLink, sendTo, listen } from './live.js';

// Compass directions, clockwise from north. Unit-ish steps (diagonals
// shortened so every direction is about as fast).
const DIRS = [[0, -1], [0.71, -0.71], [1, 0], [0.71, 0.71], [0, 1], [-0.71, 0.71], [-1, 0], [-0.71, -0.71]];
const SIZE = 100;
export const SPEED = 2.4; // map units per second for a speed-1 wind
const RATE = 1.6; // layers per second while climbing or sinking to the next layer

const T = {
  en: {
    solver: (way) => `You fly the balloon and work the vent, which takes it down one layer of air. Your partner works the burner, which takes it up one layer, and knows which way each layer blows. ${way ? 'Fly over the cottage first, then land' : 'Land'} in the field.`,
    guide: (way) => `You work the burner, which takes the balloon up one layer of air, and you have the wind chart. Your partner sees the countryside and works the vent. Each layer pushes the balloon a different way: change layer to steer, and ${way ? 'fly over the cottage, then land' : 'land'} in the field.`,
    vent: 'Vent ⬇',
    burner: 'Burner 🔥',
    upOne: 'Up one layer',
    downOne: 'Down one layer',
    alt: 'Height',
    ground: 'Ground',
    layer: (k) => `Layer ${k}`,
    blows: (dir) => `pushes towards the ${dir}`,
    calm: 'no wind',
    speeds: ['', 'light breeze', 'steady wind', 'strong wind'],
    dirs: ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'],
    landed: 'Landed… but not in the field.',
    out: 'Blown out of the map! Back to the start.',
    way: 'Over the cottage: the picnic basket drops! 🧺',
    needWay: 'Landed in the field, but the cottage is still waiting for its basket.',
    done: 'A perfect landing!',
    solverNote: 'North is up. The dark shadow on the ground is where the balloon really is. Tell your partner where you need to go; they know which layer goes there.',
    guideNote: 'The arrows point where each layer pushes the balloon, with north up. The ring shows how high the balloon is right now.',
    chart: 'Wind chart',
  },
  fr: {
    solver: (way) => `Tu pilotes la montgolfière et tu as la soupape, qui la fait descendre d'une couche d'air. Ton partenaire a le brûleur, qui la fait monter d'une couche, et sait dans quel sens souffle chaque couche. ${way ? 'Survolez d\'abord la chaumière, puis posez-vous' : 'Posez-vous'} dans le champ.`,
    guide: (way) => `Tu as le brûleur, qui fait monter la montgolfière d'une couche d'air, et la carte des vents. Ton partenaire voit la campagne et a la soupape. Chaque couche pousse la montgolfière dans un sens différent : changez de couche pour vous diriger, et ${way ? 'survolez la chaumière, puis posez-vous' : 'posez-vous'} dans le champ.`,
    vent: 'Soupape ⬇',
    burner: 'Brûleur 🔥',
    upOne: 'Monter d\'une couche',
    downOne: 'Descendre d\'une couche',
    alt: 'Hauteur',
    ground: 'Sol',
    layer: (k) => `Couche ${k}`,
    blows: (dir) => `pousse vers le ${dir}`,
    calm: 'pas de vent',
    speeds: ['', 'petite brise', 'vent régulier', 'vent fort'],
    dirs: ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'],
    landed: 'Posés… mais pas dans le champ.',
    out: 'Emportés hors de la carte ! Retour au départ.',
    way: 'Au-dessus de la chaumière : le panier de pique-nique tombe ! 🧺',
    needWay: 'Posés dans le champ, mais la chaumière attend toujours son panier.',
    done: 'Un atterrissage parfait !',
    solverNote: 'Le nord est en haut. L\'ombre sur le sol montre où est vraiment la montgolfière. Dis à ton partenaire où tu dois aller ; il sait quelle couche y mène.',
    guideNote: 'Les flèches montrent où chaque couche pousse la montgolfière, nord en haut. L\'anneau montre à quelle hauteur elle est en ce moment.',
    chart: 'Carte des vents',
  },
};

const LEVELS = [
  { layers: 3, field: 10, way: false },
  { layers: 4, field: 9, way: true },
  { layers: 5, field: 8, way: true },
];
// Gaps (in eighths of a turn) between the directions of one layer and the
// next. Every gap, the last layer back to the first included, is under half
// a turn, so mixing layers can take the balloon anywhere.
const GAPS = { 3: [[3, 3, 2]], 4: [[2, 2, 2, 2], [3, 2, 2, 1], [3, 3, 1, 1], [3, 1, 3, 1]], 5: [[2, 2, 2, 1, 1], [3, 2, 1, 1, 1], [2, 1, 2, 1, 2], [3, 1, 2, 1, 1]] };

const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
const STEPS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
const cross = (u, v) => u[0] * v[1] - u[1] * v[0];

/** Can the trip from p to q be flown with two neighbouring layers? (whole numbers only) */
export function easyTrip(winds, p, q) {
  const v = [q[0] - p[0], q[1] - p[1]];
  for (let k = 0; k + 1 < winds.length; k++) {
    const a = STEPS[winds[k].dir];
    const b = STEPS[winds[k + 1].dir];
    const ab = cross(a, b);
    if (cross(a, v) * ab >= 0 && cross(v, b) * ab >= 0 && (a[0] * v[0] + a[1] * v[1] > 0 || b[0] * v[0] + b[1] * v[1] > 0)) return true;
  }
  return false;
}

function generate(rng, level) {
  const cfg = LEVELS[level];
  // Like real winds, the direction turns a little with every layer, always
  // the same way round (clockwise or not), so neighbouring layers are cousins.
  const gaps = rng.shuffle(rng.pick(GAPS[cfg.layers]));
  const turn = rng.chance(0.5) ? 1 : 7;
  let dir = rng.int(0, 7);
  const winds = gaps.map((g) => { const w = { dir, speed: rng.int(1, 3) }; dir = (dir + g * turn) % 8; return w; });
  const spot = () => [rng.int(16, SIZE - 16), rng.int(16, SIZE - 16)];
  let start; let field; let way = null;
  for (;;) {
    start = spot();
    field = spot();
    if (dist2(start, field) < 40 * 40 || dist2(start, field) > 65 * 65) continue;
    if (cfg.way) {
      way = spot();
      if (dist2(way, start) < 25 * 25 || dist2(way, field) < 25 * 25) continue;
      if (!easyTrip(winds, start, way) || !easyTrip(winds, way, field)) continue;
    } else if (!easyTrip(winds, start, field)) continue;
    break;
  }
  // Scenery: trees and ponds, away from the field, the start and the cottage.
  const trees = [];
  const ponds = [];
  for (let k = 0; k < 60 && trees.length < 14; k++) {
    const p = [rng.int(4, SIZE - 4), rng.int(4, SIZE - 4)];
    if ([start, field, way].some((q) => q && dist2(p, q) < 15 * 15)) continue;
    if (p[0] > 84 && p[1] < 20) continue; // the compass corner
    if (rng.chance(0.2) && ponds.length < 2) ponds.push(p);
    else trees.push(p);
  }
  return { winds, start, field, r: cfg.field, way, trees, ponds };
}

const answer = (d) => d.winds.map((w) => `${w.dir}:${w.speed}`);
const check = (d, v) => Array.isArray(v) && v.join() === answer(d).join(); // flown live, never typed

/** The wind layer for an altitude (0 = on the ground, no wind). */
export const layerAt = (alt) => (alt < 0.5 ? 0 : Math.min(Math.round(alt), 99));

/**
 * One step of flight. The balloon climbs or sinks smoothly towards its
 * target layer (0 = the ground), and the layer it is in pushes it along.
 */
export function step(d, st, dt) {
  let alt = st.alt;
  if (alt < st.target) alt = Math.min(st.target, alt + RATE * dt);
  else if (alt > st.target) alt = Math.max(st.target, alt - RATE * dt);
  const k = layerAt(alt);
  let { x, y } = st;
  if (k > 0) {
    const w = d.winds[k - 1];
    x += DIRS[w.dir][0] * w.speed * SPEED * dt;
    y += DIRS[w.dir][1] * w.speed * SPEED * dt;
  }
  return { x, y, alt, target: st.target };
}

export const inField = (d, st) => dist2([st.x, st.y], d.field) <= d.r * d.r;
export const overWay = (d, st) => !!d.way && dist2([st.x, st.y], d.way) <= 8 * 8;

function arrow(dir) {
  return s('svg', { viewBox: '-10 -10 20 20', class: 'bl-arrow' },
    s('g', { transform: `rotate(${dir * 45})` },
      s('path', { d: 'M0 -8 L5 -1 L1.6 -1 L1.6 8 L-1.6 8 L-1.6 -1 L-5 -1 Z' })));
}

function gauge(d, L) {
  const top = d.winds.length;
  const H = 150;
  const y = (alt) => H - 8 - (alt / (top + 0.5)) * (H - 16);
  const bands = [];
  for (let k = 1; k <= top; k++) {
    bands.push(s('rect', { x: 0, y: y(k + 0.5), width: 30, height: y(k - 0.5) - y(k + 0.5), class: `bl-band${k % 2 ? ' odd' : ''}` }));
    bands.push(s('text', { x: 15, y: y(k) + 4, class: 'bl-band-n', 'text-anchor': 'middle' }, String(k)));
  }
  const marker = s('g', { class: 'bl-marker' }, s('circle', { cx: 15, cy: 0, r: 6 }));
  const el = h('div', { class: 'bl-gauge' }, h('div', { class: 'small' }, L.alt),
    s('svg', { viewBox: `-2 0 34 ${H}` },
      s('rect', { x: 0, y: y(0.5), width: 30, height: H - y(0.5), class: 'bl-ground' }),
      bands, marker));
  return { el, set: (alt) => marker.setAttribute('transform', `translate(0 ${y(alt).toFixed(1)})`) };
}

function render(d, ctx, me) {
  const L = tr(T);
  const owner = me === 's';
  let st = { x: d.start[0], y: d.start[1], alt: 0, target: 0 };
  let way = !d.way;
  let done = false;
  let wasLanded = true;

  const status = h('p', { class: 'bl-status' });
  let holdUntil = 0;
  const say = (msg, ms = 2600) => {
    status.textContent = msg;
    holdUntil = Date.now() + ms;
    setTimeout(() => { if (Date.now() >= holdUntil && !done) status.textContent = ''; }, ms + 100);
  };
  const g = gauge(d, L);

  // ---- the solver's map ----
  let balloon = null;
  let shadow = null;
  let cottage = null;
  let mapEl = null;
  if (owner) {
    shadow = s('ellipse', { rx: 3.2, ry: 2, class: 'bl-shadow' });
    balloon = s('g', { class: 'bl-balloon' },
      s('line', { x1: -2.4, y1: 3.6, x2: -1.2, y2: 7, class: 'bl-rope' }),
      s('line', { x1: 2.4, y1: 3.6, x2: 1.2, y2: 7, class: 'bl-rope' }),
      s('rect', { x: -1.6, y: 6.6, width: 3.2, height: 2.4, rx: 0.5, class: 'bl-basket' }),
      s('ellipse', { cx: 0, cy: 0, rx: 5, ry: 5.4, class: 'bl-env' }),
      s('ellipse', { cx: 0, cy: 0, rx: 2.4, ry: 5.4, class: 'bl-stripe' }),
      s('ellipse', { cx: 0, cy: 0, rx: 0.8, ry: 5.4, class: 'bl-env' }));
    cottage = d.way ? s('text', { x: d.way[0], y: d.way[1] + 3, class: 'bl-cottage', 'text-anchor': 'middle' }, '🏡') : null;
    mapEl = s('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'bl-map' },
      s('rect', { x: 0, y: 0, width: SIZE, height: SIZE, class: 'bl-land' }),
      d.ponds.map(([x, y]) => s('ellipse', { cx: x, cy: y, rx: 6, ry: 4, class: 'bl-pond' })),
      d.trees.map(([x, y]) => s('circle', { cx: x, cy: y, r: 2.3, class: 'bl-tree' })),
      s('circle', { cx: d.field[0], cy: d.field[1], r: d.r, class: 'bl-field' }),
      s('path', { d: `M${d.field[0] - 3} ${d.field[1] - 3} L${d.field[0] + 3} ${d.field[1] + 3} M${d.field[0] + 3} ${d.field[1] - 3} L${d.field[0] - 3} ${d.field[1] + 3}`, class: 'bl-x' }),
      s('circle', { cx: d.start[0], cy: d.start[1], r: 2, class: 'bl-start' }),
      cottage,
      s('text', { x: 94, y: 9, class: 'bl-north', 'text-anchor': 'middle' }, 'N'),
      s('path', { d: 'M94 11 L96 15 L92 15 Z', class: 'bl-north-tip' }),
      shadow, balloon);
  }
  const draw = () => {
    g.set(st.alt);
    if (owner) {
      shadow.setAttribute('cx', st.x.toFixed(2));
      shadow.setAttribute('cy', st.y.toFixed(2));
      const lift = st.alt * 3.2;
      const scale = 0.85 + st.alt * 0.06;
      balloon.setAttribute('transform', `translate(${st.x.toFixed(2)} ${(st.y - 8 - lift).toFixed(2)}) scale(${scale.toFixed(3)})`);
      if (cottage) cottage.classList.toggle('done', way);
    } else {
      rows.forEach((r, i) => r.classList.toggle('here', layerAt(st.alt) === i + 1));
      groundRow.classList.toggle('here', st.alt < 0.5);
    }
  };

  // ---- the guide's wind chart ----
  const rows = owner ? [] : d.winds.map((w, i) => h('div', { class: 'bl-row' },
    h('b', {}, L.layer(i + 1)), arrow(w.dir),
    h('span', {}, L.blows(L.dirs[w.dir]), h('br'), h('small', {}, `${'💨'.repeat(w.speed)} ${L.speeds[w.speed]}`))));
  const groundRow = owner ? null : h('div', { class: 'bl-row ground' }, h('b', {}, L.ground), h('span', {}, L.calm));

  // ---- the flight, run by the solver's phone ----
  let last = 0;
  const broadcast = (ev = null) => sendTo(ctx, { st, way, done, ev });
  const event = (ev) => {
    if (ev === 'out') { audio.fail(); say(L.out); if (owner) shake(mapEl); } else if (ev === 'way') { audio.chime(988); say(L.way); } else if (ev === 'landed') say(L.landed); else if (ev === 'needWay') say(L.needWay); else if (ev === 'win') { audio.success(); status.textContent = L.done; }
  };
  const tick = () => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (done) return;
    st = step(d, st, dt);
    let ev = null;
    if (st.x < 0 || st.y < 0 || st.x > SIZE || st.y > SIZE) {
      ctx.mistake();
      st = { x: d.start[0], y: d.start[1], alt: 0, target: 0 };
      ev = 'out';
      wasLanded = true;
    } else {
      if (!way && overWay(d, st)) { way = true; ev = 'way'; }
      const landed = st.alt <= 0;
      if (landed && !wasLanded) {
        if (inField(d, st) && way) {
          done = true;
          ev = 'win';
          setTimeout(() => ctx.solve(), 1500);
        } else ev = inField(d, st) ? 'needWay' : 'landed';
      }
      wasLanded = landed;
    }
    if (ev) event(ev);
    draw();
    if (ev || now - lastSent > 120) { broadcast(ev); lastSent = now; }
  };
  let lastSent = 0;
  if (owner) {
    last = performance.now();
    const iv = setInterval(tick, 40);
    ctx.onCleanup(() => clearInterval(iv));
  }

  // Each press moves the target one layer (the solver's phone decides).
  const move = (k) => {
    if (done) return;
    st = { ...st, target: Math.max(0, Math.min(d.winds.length, st.target + k)) };
    audio.click();
  };
  const btn = h('button', {
    class: `btn bl-press ${owner ? 'vent' : 'burner'}`,
    onclick: () => {
      audio.unlock();
      if (owner) move(-1);
      else sendTo(ctx, { burn: 1 });
      btn.classList.remove('pressed');
      void btn.offsetWidth;
      btn.classList.add('pressed');
    },
  }, h('span', {}, owner ? L.vent : L.burner), h('small', {}, owner ? L.downOne : L.upOne));

  listen(ctx, (m) => {
    if (owner) {
      if (m.burn && ctx.link && ctx.link.connected()) move(1);
      if (m.sync) broadcast(done ? 'win' : null);
      return;
    }
    if (!m.st) return;
    st = m.st;
    way = m.way;
    done = m.done;
    if (m.ev) event(m.ev);
    draw();
  });
  const hello = () => (owner ? broadcast(done ? 'win' : null) : sendTo(ctx, { sync: 1 }));
  const offline = needsLink(ctx, hello);
  setTimeout(hello, 0);
  draw();

  const view = owner
    ? h('div', { class: 'bl-view' }, mapEl, g.el)
    : h('div', { class: 'bl-view' }, h('div', { class: 'bl-chart' }, h('h3', {}, L.chart), [...rows].reverse(), groundRow), g.el);
  return h('div', { class: `puzzle balloon${owner ? '' : ' bl-guide'}` }, offline, view, status, btn,
    note(h('p', { class: 'small' }, owner ? L.solverNote : L.guideNote)));
}

export default {
  id: 'balloon',
  name: 'The hot-air balloon',
  realtime: true,
  flavor: [
    { en: ['The Balloon Shed', 'A wicker basket, a patched silk envelope, and a note: "the winds change with height".'],
      fr: ['Le Hangar à montgolfière', 'Une nacelle en osier, une enveloppe de soie rapiécée, et un mot : « les vents changent avec la hauteur ».'] },
    { en: ['The Roof Terrace', 'A balloon is tied to the chimney, already warm, tugging at its rope.'],
      fr: ['La Terrasse du toit', 'Une montgolfière est attachée à la cheminée, déjà chaude, qui tire sur sa corde.'] },
    { en: ['The Map Room', 'Old charts of the valley cover the walls, and through the window, a basket waits on the lawn.'],
      fr: ['La Salle des cartes', 'De vieilles cartes de la vallée couvrent les murs, et par la fenêtre, une nacelle attend sur la pelouse.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Winds, layer 1 up: ${d.winds.map((w) => `${T.en.dirs[w.dir]} ×${w.speed}`).join(', ')}. Field at (${d.field.join(', ')})${d.way ? `, cottage at (${d.way.join(', ')})` : ''}.`,
  check,
  solverHint: (d) => tr(T).solver(!!d.way),
  guideHint: (d) => tr(T).guide(!!d.way),
  renderSolver: (d, ctx) => render(d, ctx, 's'),
  renderGuide: (d, ctx) => render(d, ctx, 'g'),
};
