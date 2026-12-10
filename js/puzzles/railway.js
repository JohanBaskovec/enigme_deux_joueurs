// The model railway (real time): trains run from the tunnel through a tree
// of switches to the stations. The switches are shared out between the two
// phones. The solver sees what each train carries (its colour); the guide
// sees which colour each station takes. Both see the trains and switches.
import { h, s, shake } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { PALETTE } from '../art.js';
import { tr, colorName } from '../i18n.js';
import { range } from '../rng.js';
import { needsLink, sendTo, listen } from './live.js';

const COLS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'white'];
const LETTERS = 'ABCDEFG';

const T = {
  en: {
    solver: (n) => `Trains come out of the tunnel and roll through the switches to the stations. You can see what each train carries (its colour), but not which station wants it; your partner knows. Some switches are yours, some are theirs. Deliver ${n} trains to the right stations.`,
    guide: (n) => `You know which colour each station takes, but your trains are only lamps in the dark: your partner sees their colours. Some switches are yours, some are theirs. Get ${n} trains to the right stations together.`,
    start: 'Open the line',
    waiting: 'The line is closed.',
    next: 'Next out of the tunnel:',
    count: (k, n) => `Delivered: ${k} / ${n}`,
    ok: (st) => `Delivered to station ${st}!`,
    wrong: (st) => `Wrong station (${st})! The stationmaster is not pleased.`,
    done: 'Every train delivered. Toot toot!',
    yours: 'Your switches are the bright ones: tap them to change the way. The dim ones are your partner\'s.',
    station: 'Station',
  },
  fr: {
    solver: (n) => `Des trains sortent du tunnel et passent les aiguillages jusqu'aux gares. Tu vois ce que chaque train transporte (sa couleur), mais pas quelle gare l'attend ; ton partenaire le sait. Certains aiguillages sont à toi, d'autres à lui. Livrez ${n} trains à la bonne gare.`,
    guide: (n) => `Tu sais quelle couleur attend chaque gare, mais tes trains ne sont que des lanternes dans le noir : ton partenaire voit leurs couleurs. Certains aiguillages sont à toi, d'autres à lui. Amenez ensemble ${n} trains à la bonne gare.`,
    start: 'Ouvrir la ligne',
    waiting: 'La ligne est fermée.',
    next: 'Prochains trains :',
    count: (k, n) => `Livrés : ${k} / ${n}`,
    ok: (st) => `Livré en gare ${st} !`,
    wrong: (st) => `Mauvaise gare (${st}) ! Le chef de gare n'est pas content.`,
    done: 'Tous les trains sont livrés. Tchou tchou !',
    yours: 'Tes aiguillages sont les plus clairs : touche-les pour changer la voie. Les pâles sont à ton partenaire.',
    station: 'Gare',
  },
};

const LEVELS = [
  { depth: 2, colors: 4, goal: 5, every: 10, speed: 8 },
  { depth: 3, colors: 4, goal: 6, every: 8.5, speed: 9 },
  { depth: 3, colors: 8, goal: 7, every: 7, speed: 10 },
];

function generate(rng, level) {
  const cfg = LEVELS[level];
  const n = 2 ** cfg.depth;
  const palette = rng.sample(COLS, cfg.colors);
  // Every colour has at least one station; with fewer colours, each has two.
  const stations = rng.shuffle(range(n).map((i) => palette[i % cfg.colors]));
  const trains = [];
  while (trains.length < cfg.goal + 4) {
    const c = rng.pick(palette);
    if (c !== trains[trains.length - 1]) trains.push(c);
  }
  return { depth: cfg.depth, stations, trains, goal: cfg.goal, every: cfg.every, speed: cfg.speed };
}

const answer = (d) => d.trains.slice(0, d.goal).map((c) => d.stations.map((x, i) => (x === c ? i + 1 : 0)).filter(Boolean).join('/'));
const check = (d, v) => Array.isArray(v) && v.join() === answer(d).join();

// ---- the track (switch nodes 1 .. 2^depth - 1, heap order; stations after) ----
export function layout(depth) {
  const pos = {};
  const n = 2 ** depth;
  for (let node = 1; node < 2 * n; node++) {
    const k = Math.floor(Math.log2(node));
    const i = node - 2 ** k;
    const x = k === depth ? 92 : 16 + (k * 66) / depth;
    pos[node] = [x, ((i + 0.5) / 2 ** k) * 100];
  }
  pos[0] = [2, 50]; // the tunnel
  return pos;
}
/** Whose switch is it? Depth 0 the solver's, depth 1 the guide's, then shared out half and half. */
export function owner(node) {
  const k = Math.floor(Math.log2(node));
  if (k === 0) return 's';
  if (k === 1) return 'g';
  return node - 2 ** k < 2 ** (k - 1) ? 's' : 'g';
}

function render(d, ctx, me) {
  const L = tr(T);
  const own = me === 's';
  const n = 2 ** d.depth;
  const pos = layout(d.depth);
  let sw = Array(n).fill(0); // switch state per node: 0 = upper branch, 1 = lower
  let trains = []; // {k: index, from, to, p: 0..1}
  let spawned = 0;
  let delivered = 0;
  let running = false;
  let done = false;
  let clock = 0;

  const status = h('p', { class: 'rr-status' });
  const count = h('p', { class: 'rr-count' });
  const queue = h('div', { class: 'rr-queue' });
  let holdUntil = 0;
  const say = (msg) => { status.textContent = msg; holdUntil = Date.now() + 2600; };

  // ---- drawing ----
  const branch = {};
  const tracks = [];
  const seg = (a, b, cls) => s('line', { x1: pos[a][0], y1: pos[a][1], x2: pos[b][0], y2: pos[b][1], class: cls });
  tracks.push(seg(0, 1, 'rr-track on'));
  for (let node = 1; node < n; node++) {
    branch[node] = [seg(node, 2 * node, 'rr-track'), seg(node, 2 * node + 1, 'rr-track')];
    tracks.push(...branch[node]);
  }
  const switches = range(n - 1).map((i) => {
    const node = i + 1;
    const mine = owner(node) === me;
    return s('g', { class: `rr-switch${mine ? ' mine' : ''}`, onclick: mine ? () => flip(node) : null },
      s('circle', { cx: pos[node][0], cy: pos[node][1], r: 4.4 }),
      s('text', { x: pos[node][0], y: pos[node][1] + 1.6, 'text-anchor': 'middle' }, LETTERS[i]));
  });
  const stationEls = range(n).map((i) => {
    const [x, y] = pos[n + i];
    const col = own ? null : PALETTE[d.stations[i]];
    return s('g', { class: 'rr-station' },
      s('rect', { x: x - 3, y: y - 4.2, width: 9, height: 8.4, rx: 1.5, fill: col || '#5b5670' }),
      s('text', { x: x + 1.5, y: y + 1.5, 'text-anchor': 'middle', class: col ? 'dark' : '' }, String(i + 1)));
  });
  const trainLayer = s('g', {});
  const tall = 2 ** d.depth > 4 ? 100 : 80;
  const map = s('svg', { viewBox: `0 ${(100 - tall) / 2} 100 ${tall}`, class: 'rr-map' },
    s('rect', { x: 0, y: 0, width: 100, height: 100, class: 'rr-ground' }),
    tracks, s('path', { d: 'M0 44 L4 44 L6 50 L4 56 L0 56 Z', class: 'rr-tunnel' }),
    stationEls, trainLayer, switches);

  const where = (tn) => {
    const [x1, y1] = pos[tn.from];
    const [x2, y2] = pos[tn.to];
    return [x1 + (x2 - x1) * tn.p, y1 + (y2 - y1) * tn.p, Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI];
  };
  const draw = () => {
    for (let node = 1; node < n; node++) {
      branch[node][0].classList.toggle('on', sw[node] === 0);
      branch[node][1].classList.toggle('on', sw[node] === 1);
    }
    trainLayer.replaceChildren(...trains.map((tn) => {
      const [x, y, a] = where(tn);
      const col = own ? PALETTE[d.trains[tn.k]] : '#e8e2d0';
      return s('g', { transform: `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${a.toFixed(1)})` },
        s('rect', { x: -4, y: -2, width: 8, height: 4, rx: 1, fill: col, class: 'rr-train' }),
        own ? null : s('circle', { cx: 3, cy: 0, r: 1, class: 'rr-lamp' }));
    }));
    count.textContent = L.count(delivered, d.goal);
    if (own) {
      queue.replaceChildren(h('span', { class: 'small' }, L.next),
        ...d.trains.slice(spawned, spawned + 2).map((c) => h('span', { class: 'rr-chip', style: { background: PALETTE[c] } }, colorName(c))));
    }
    startBtn.hidden = running || done;
    if (!running && !done) status.textContent = L.waiting;
    else if (!done && Date.now() > holdUntil) status.textContent = '';
  };

  // ---- the line, run by the solver's phone ----
  const broadcast = (ev = null, extra = {}) => sendTo(ctx, { sw, trains, spawned, delivered, running, done, ev, ...extra });
  const event = (ev, x) => {
    if (ev === 'ok') { audio.chime(660 + delivered * 60); say(L.ok(x)); }
    else if (ev === 'wrong') { audio.fail(); shake(map); say(L.wrong(x)); }
    else if (ev === 'win') { audio.success(); status.textContent = L.done; }
  };
  function flip(node) {
    audio.unlock();
    if (done) return;
    if (own) { sw = sw.map((v, i) => (i === node ? 1 - v : v)); audio.click(); draw(); broadcast(); }
    else sendTo(ctx, { flip: node });
  }
  const begin = () => {
    if (running || done || !(ctx.link && ctx.link.connected())) return;
    running = true;
    clock = d.every - 2; // first train in 2 seconds
    broadcast();
    draw();
  };
  if (own) {
    let last = performance.now();
    let lastSent = 0;
    const iv = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!running || done || !(ctx.link && ctx.link.connected())) return;
      clock += dt;
      let ev = null;
      let x = null;
      if (clock >= d.every && spawned < d.trains.length) {
        clock -= d.every;
        trains.push({ k: spawned++, from: 0, to: 1, p: 0 });
      }
      for (const tn of trains) {
        const len = Math.hypot(pos[tn.to][0] - pos[tn.from][0], pos[tn.to][1] - pos[tn.from][1]);
        tn.p += (d.speed * dt) / len;
        if (tn.p < 1) continue;
        if (tn.to >= n) {
          tn.gone = true;
          const st = tn.to - n;
          x = st + 1;
          if (d.stations[st] === d.trains[tn.k]) {
            delivered++;
            ev = 'ok';
            if (delivered >= d.goal) { done = true; ev = 'win'; setTimeout(() => ctx.solve(), 1500); }
          } else { ev = 'wrong'; ctx.mistake(); }
          continue;
        }
        // At a switch: take the branch it is set to now.
        const node = tn.to;
        tn.from = node;
        tn.to = 2 * node + sw[node];
        tn.p -= 1;
      }
      trains = trains.filter((tn) => !tn.gone);
      // Ran out of trains without enough deliveries: send the same ones round again.
      if (spawned >= d.trains.length && !trains.length && !done) spawned = 0;
      if (ev === 'win') event('ok', x);
      if (ev) event(ev, x);
      draw();
      if (ev || now - lastSent > 100) { broadcast(ev, { x }); lastSent = now; }
    }, 40);
    ctx.onCleanup(() => clearInterval(iv));
  }

  const startBtn = h('button', { class: 'btn primary', onclick: () => { audio.unlock(); if (own) begin(); else sendTo(ctx, { req: 'start' }); } }, L.start);
  listen(ctx, (m) => {
    if (own) {
      if (m.flip && owner(m.flip) === 'g') { sw = sw.map((v, i) => (i === m.flip ? 1 - v : v)); draw(); broadcast(); }
      if (m.req === 'start') begin();
      if (m.sync) broadcast();
      return;
    }
    if (!m.sw) return;
    ({ sw, trains, spawned, delivered, running, done } = m);
    if (m.ev === 'win') event('ok', m.x);
    if (m.ev) event(m.ev, m.x);
    draw();
  });
  const hello = () => (own ? broadcast() : sendTo(ctx, { sync: 1 }));
  const offline = needsLink(ctx, hello);
  setTimeout(hello, 0);
  draw();

  return h('div', { class: 'puzzle railway' }, offline, count, own ? queue : null, map, status, startBtn,
    note(h('p', { class: 'small' }, L.yours)));
}

export default {
  id: 'railway',
  name: 'The model railway',
  realtime: true,
  flavor: [
    { en: ['The Attic Railway', 'Under the roof beams, a whole little world: hills of papier-mâché, a tunnel, and tiny stations.'],
      fr: ['Le Train du grenier', 'Sous les poutres du toit, tout un petit monde : des collines en papier mâché, un tunnel et de minuscules gares.'] },
    { en: ['The Signal Box', 'Levers, lamps and a timetable pinned to the wall. In the distance, a whistle.'],
      fr: ['Le Poste d\'aiguillage', 'Des leviers, des lampes et un horaire punaisé au mur. Au loin, un sifflet.'] },
    { en: ['The Toy Room', 'A model railway takes up the whole floor. The trains are already loaded and waiting.'],
      fr: ['La Salle des jouets', 'Un train électrique occupe tout le plancher. Les wagons sont déjà chargés et attendent.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Stations for the trains: ${answer(d).join(', ')}`,
  check,
  solverHint: (d) => tr(T).solver(d.goal),
  guideHint: (d) => tr(T).guide(d.goal),
  renderSolver: (d, ctx) => render(d, ctx, 's'),
  renderGuide: (d, ctx) => render(d, ctx, 'g'),
};
