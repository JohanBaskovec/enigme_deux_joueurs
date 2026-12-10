// The twin keepers (real time, connected phones only): two little keepers,
// a fox and an owl, one per phone, in a castle of coloured doors. A door
// stays open only while someone stands on a pressure plate of its colour, so
// the keepers have to take turns holding doors for each other until both
// reach the stars. The solver's phone moves both keepers.
import { h, s, shake } from '../ui.js';
import { note } from '../widgets.js';
import { PALETTE } from '../art.js';
import * as audio from '../audio.js';
import { range } from '../rng.js';
import { tr } from '../i18n.js';
import { needsLink, sendTo, listen, dpad, STEP } from './live.js';

const DOOR_COLORS = ['red', 'blue', 'green'];
const ICON = { s: '🦊', g: '🦉' };

const T = {
  en: {
    solver: 'You are the fox 🦊, your partner is the owl 🦉: you each move your own keeper. A door stays open only while someone stands on a plate of its colour. Get both keepers onto the stars ⭐.',
    guide: 'You are the owl 🦉, your partner is the fox 🦊: you each move your own keeper. A door stays open only while someone stands on a plate of its colour. Get both keepers onto the stars ⭐.',
    you: (i) => `You are the ${i === '🦊' ? 'fox' : 'owl'} ${i}`,
    restart: '↺ Start over',
    blocked: 'Bump!',
    doorShut: 'That door is shut: someone has to stand on a plate of its colour.',
    win: 'Both keepers made it!',
    legend: 'Plates (round) hold the door of the same colour open while someone stands on them. Keepers can\'t walk through each other. Stuck? Start over: it moves both keepers back.',
  },
  fr: {
    solver: 'Tu es le renard 🦊, ton partenaire est la chouette 🦉 : chacun déplace son gardien. Une porte ne reste ouverte que tant que quelqu\'un se tient sur une dalle de sa couleur. Amenez les deux gardiens sur les étoiles ⭐.',
    guide: 'Tu es la chouette 🦉, ton partenaire est le renard 🦊 : chacun déplace son gardien. Une porte ne reste ouverte que tant que quelqu\'un se tient sur une dalle de sa couleur. Amenez les deux gardiens sur les étoiles ⭐.',
    you: (i) => `Tu es ${i === '🦊' ? 'le renard' : 'la chouette'} ${i}`,
    restart: '↺ Recommencer',
    blocked: 'Bong !',
    doorShut: 'Cette porte est fermée : il faut que quelqu\'un se tienne sur une dalle de sa couleur.',
    win: 'Les deux gardiens sont arrivés !',
    legend: 'Les dalles (rondes) gardent ouverte la porte de leur couleur tant que quelqu\'un se tient dessus. Les gardiens ne peuvent pas se traverser. Bloqués ? Recommencez : les deux gardiens retournent au départ.',
  },
};

const LEVELS = [
  { w: 7, h: 5, splits: [[3, 1]], blocks: 1, minMoves: 10 },
  { w: 10, h: 5, splits: [[3, 1], [6, 1]], blocks: 2, minMoves: 18 },
  { w: 11, h: 6, splits: [[3, 1], [7, 2]], blocks: 3, minMoves: 22 },
];

/** Is the door at `cell` open with the keepers at a and b? */
function isOpen(d, cell, a, b) {
  if (cell === a || cell === b) return true;
  const color = d.doors[cell];
  return d.plates.some(([c, col]) => col === color && (c === a || c === b));
}

/** Where a keeper standing at `from` ends up moving `dir` (or -1). */
export function target(d, from, dir, other, me) {
  const [dx, dy] = STEP[dir];
  const x = (from % d.w) + dx;
  const y = Math.floor(from / d.w) + dy;
  if (x < 0 || y < 0 || x >= d.w || y >= d.h) return -1;
  const c = y * d.w + x;
  if (d.walls.includes(c) || c === other) return -1;
  if (d.doors[c] != null && !isOpen(d, c, me, other)) return -2;
  return c;
}

/** Shortest list of moves [[who, dir]…] getting both keepers onto the stars. */
function solve(d) {
  const N = d.w * d.h;
  const startKey = d.start[0] * N + d.start[1];
  const prev = new Map([[startKey, null]]);
  const queue = [startKey];
  const goal = (a, b) => (a === d.goals[0] && b === d.goals[1]) || (a === d.goals[1] && b === d.goals[0]);
  while (queue.length) {
    const k = queue.shift();
    const a = Math.floor(k / N);
    const b = k % N;
    if (goal(a, b)) {
      const moves = [];
      for (let cur = k; prev.get(cur); cur = prev.get(cur)[0]) moves.unshift(prev.get(cur)[1]);
      return moves;
    }
    for (const dir of Object.keys(STEP)) {
      const na = target(d, a, dir, b, a);
      if (na >= 0 && !prev.has(na * N + b)) {
        prev.set(na * N + b, [k, ['s', dir]]);
        queue.push(na * N + b);
      }
      const nb = target(d, b, dir, a, b);
      if (nb >= 0 && !prev.has(a * N + nb)) {
        prev.set(a * N + nb, [k, ['g', dir]]);
        queue.push(a * N + nb);
      }
    }
  }
  return null;
}

function generate(rng, level) {
  const cfg = LEVELS[level];
  const { w, h: hh } = cfg;
  for (;;) {
    const walls = [];
    const doors = {};
    const colors = rng.shuffle(DOOR_COLORS);
    let ci = 0;
    for (const [x, gaps] of cfg.splits) {
      const rows = rng.sample(range(hh), gaps);
      for (let y = 0; y < hh; y++) {
        if (rows.includes(y)) doors[y * w + x] = colors[ci++];
        else walls.push(y * w + x);
      }
    }
    const xs = [0, ...cfg.splits.map(([x]) => x), w];
    const roomOf = (c) => xs.findIndex((x, i) => (c % w) >= x && (c % w) < xs[i + 1]) ;
    const doorCells = Object.keys(doors).map(Number);
    const nextToDoor = (c) => doorCells.some((dc) => Math.abs((dc % w) - (c % w)) + Math.abs(Math.floor(dc / w) - Math.floor(c / w)) === 1);
    let free = range(w * hh).filter((c) => !walls.includes(c) && doors[c] == null);
    const pickFree = (pred = () => true) => {
      const opts = free.filter(pred);
      if (!opts.length) return -1;
      const c = rng.pick(opts);
      free = free.filter((f) => f !== c);
      return c;
    };
    for (let k = 0; k < cfg.blocks; k++) {
      const c = pickFree((f) => !nextToDoor(f));
      if (c >= 0) walls.push(c);
    }
    const last = cfg.splits.length;
    const start = [pickFree((c) => roomOf(c) === 0), pickFree((c) => roomOf(c) === 0)];
    const goals = [pickFree((c) => roomOf(c) === last), pickFree((c) => roomOf(c) === last)];
    const usedColors = [...new Set(Object.values(doors))];
    const plates = [];
    for (const col of usedColors) {
      const n = rng.int(1, 2);
      for (let k = 0; k < n; k++) plates.push([pickFree((c) => !nextToDoor(c) || rng.chance(0.3)), col]);
    }
    if ([...start, ...goals, ...plates.map(([c]) => c)].some((c) => c < 0)) continue;
    const d = { w, h: hh, walls: walls.sort((a, b) => a - b), doors, plates, start, goals };
    const sol = solve(d);
    if (!sol || sol.length < cfg.minMoves) continue;
    return d;
  }
}

const answer = (d) => solve(d);

/** Plays moves; true if both keepers end on the stars. */
function check(d, moves) {
  let [a, b] = d.start;
  for (const [who, dir] of moves) {
    if (who === 's') {
      const c = target(d, a, dir, b, a);
      if (c >= 0) a = c;
    } else {
      const c = target(d, b, dir, a, b);
      if (c >= 0) b = c;
    }
  }
  return (a === d.goals[0] && b === d.goals[1]) || (a === d.goals[1] && b === d.goals[0]);
}

const C = 10;

function render(d, ctx, me) {
  const L = tr(T);
  const owner = me === 's';
  let pos = { s: d.start[0], g: d.start[1] };
  let done = false;
  const at = (c) => [(c % d.w) * C, Math.floor(c / d.w) * C];

  const svg = s('svg', { viewBox: `-2 -2 ${d.w * C + 4} ${d.h * C + 4}`, class: 'kp-map' },
    s('rect', { x: -2, y: -2, width: d.w * C + 4, height: d.h * C + 4, rx: 3, class: 'kp-wall' }));
  range(d.w * d.h).forEach((c) => {
    if (d.walls.includes(c)) return;
    const [x, y] = at(c);
    svg.append(s('rect', { x, y, width: C, height: C, class: 'kp-floor' }));
  });
  d.goals.forEach((c) => {
    const [x, y] = at(c);
    svg.append(s('text', { x: x + C / 2, y: y + C / 2 + 2.6, class: 'kp-token', 'text-anchor': 'middle' }, '⭐'));
  });
  d.plates.forEach(([c, col]) => {
    const [x, y] = at(c);
    svg.append(s('circle', { cx: x + C / 2, cy: y + C / 2, r: 3.6, class: 'kp-plate', fill: PALETTE[col] }));
  });
  const doorEls = Object.entries(d.doors).map(([c, col]) => {
    const [x, y] = at(Number(c));
    const el = s('rect', { x: x + 0.8, y: y + 0.4, width: C - 1.6, height: C - 0.8, rx: 1, class: 'kp-door', fill: PALETTE[col], stroke: PALETTE[col] });
    svg.append(el);
    return [Number(c), el];
  });
  const tokens = { s: s('text', { class: 'kp-token kp-keeper', 'text-anchor': 'middle' }, ICON.s), g: s('text', { class: 'kp-token kp-keeper', 'text-anchor': 'middle' }, ICON.g) };
  svg.append(tokens.s, tokens.g);
  const status = h('p', { class: 'kp-status' });

  const paint = () => {
    for (const who of ['s', 'g']) {
      const [x, y] = at(pos[who]);
      tokens[who].setAttribute('x', x + C / 2);
      tokens[who].setAttribute('y', y + C / 2 + 2.8);
      tokens[who].classList.toggle('me', who === me);
    }
    doorEls.forEach(([c, el]) => el.classList.toggle('open', isOpen(d, c, pos.s, pos.g)));
  };
  let holdUntil = 0;
  const say = (msg) => {
    status.textContent = msg;
    holdUntil = Date.now() + 1800;
    setTimeout(() => { if (Date.now() >= holdUntil && !done) status.textContent = ''; }, 1900);
  };
  const show = (ev, who) => {
    paint();
    if (ev === 'win') {
      audio.success();
      status.textContent = L.win;
    } else if (ev === 'shut' && who === me) {
      shake(svg);
      say(L.doorShut);
    } else if (ev === 'bump' && who === me) say(L.blocked);
    else if (ev === 'plate') audio.chime(440);
    else if (ev === 'step' && who === me) audio.click();
  };

  // ---- the keepers, moved by the solver's phone ----
  const broadcast = (ev = null, who = null) => sendTo(ctx, { pos, ev, who });
  const onPlate = (c) => d.plates.some(([p]) => p === c);
  const move = (who, dir) => {
    if (done) return;
    const other = who === 's' ? pos.g : pos.s;
    const c = target(d, pos[who], dir, other, pos[who]);
    let ev = c === -2 ? 'shut' : c < 0 ? 'bump' : 'step';
    if (c >= 0) {
      pos = { ...pos, [who]: c };
      if (onPlate(c)) ev = 'plate';
    }
    if (d.goals.includes(pos.s) && d.goals.includes(pos.g)) {
      done = true;
      ev = 'win';
      setTimeout(() => ctx.solve(), 1200);
    }
    show(ev, who);
    broadcast(ev, who);
  };
  const restart = () => {
    if (done) return;
    pos = { s: d.start[0], g: d.start[1] };
    paint();
    broadcast();
  };
  const press = (dir) => {
    audio.unlock();
    if (owner) move('s', dir);
    else sendTo(ctx, { mv: dir });
  };

  listen(ctx, (m) => {
    if (owner) {
      if (m.mv) move('g', m.mv);
      if (m.restart) restart();
      if (m.sync) broadcast(done ? 'win' : null);
      return;
    }
    if (!m.pos) return;
    pos = m.pos;
    if (m.ev === 'win') done = true;
    show(m.ev, m.who);
  });
  const hello = () => (owner ? broadcast() : sendTo(ctx, { sync: 1 }));
  const offline = needsLink(ctx, hello);
  setTimeout(hello, 0);
  paint();

  return h('div', { class: 'puzzle keepers' }, offline,
    h('p', { class: 'center kp-you' }, L.you(ICON[me])),
    svg, status, dpad(['U', 'L', 'R', 'D'], press),
    h('button', { class: 'btn ghost', onclick: () => { audio.unlock(); if (owner) restart(); else sendTo(ctx, { restart: 1 }); } }, L.restart),
    note(h('p', { class: 'small' }, L.legend)));
}

export default {
  id: 'keepers',
  name: 'The twin keepers',
  realtime: true,
  flavor: [
    { en: ['The Gatehouse', 'Coloured gates, worn flagstones, and two little keepers who only ever work as a pair.'],
      fr: ['Le Corps de garde', 'Des grilles colorées, des dalles usées, et deux petits gardiens qui ne travaillent qu\'à deux.'] },
    { en: ['The Clockwork Castle', 'Every flagstone clicks underfoot, and somewhere a door grinds open… then shut again.'],
      fr: ['Le Château mécanique', 'Chaque dalle cliquette sous les pas, et quelque part une porte s\'ouvre en grinçant… puis se referme.'] },
    { en: ['The Vault Corridors', 'Heavy painted doors, one after the other. Each one needs a friend standing on the right plate.'],
      fr: ['Les Couloirs du coffre', 'De lourdes portes peintes, l\'une après l\'autre. Chacune a besoin d\'un ami sur la bonne dalle.'] },
  ],
  generate,
  answer,
  answerText: (d) => answer(d).map(([who, dir]) => `${ICON[who]}${dir}`).join(' '),
  check,
  _solve: solve,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,
  renderSolver: (d, ctx) => render(d, ctx, 's'),
  renderGuide: (d, ctx) => render(d, ctx, 'g'),
};
