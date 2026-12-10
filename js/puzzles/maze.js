// Dark maze: the solver moves through a grid without seeing walls; the guide
// sees the walls and the exit but not where the solver currently is.
import { h, s, shake } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';

const T = {
  en: {
    solver: (reset) => `You can't see the walls. Your partner can. Ask them which way to go, one step at a time.${reset ? ' Bumping into a wall sends you back to the start.' : ''} You start on the ring.`,
    guide: 'You have the map of the walls. Your partner starts on the ring and must reach the door ★. You can\'t see where they are, so keep track together.',
    outer: 'That\'s the outer wall.',
    bonkReset: 'Bonk! A wall. You stumble back to the start.',
    bonk: 'Bonk! A wall.',
    map: 'Map of the walls',
    sameWay: 'Both of you see the grid the same way up.',
  },
  fr: {
    solver: (reset) => `Tu ne vois pas les murs, ton partenaire si. Demande-lui par où aller, une case à la fois.${reset ? ' Si tu te cognes contre un mur, tu reviens au départ.' : ''} Tu pars de l\'anneau.`,
    guide: 'Tu as le plan des murs. Ton partenaire part de l\'anneau et doit atteindre la porte ★. Tu ne vois pas où il se trouve : suivez sa position ensemble.',
    outer: 'C\'est le mur d\'enceinte.',
    bonkReset: 'Bonk ! Un mur. Tu reviens au départ en titubant.',
    bonk: 'Bonk ! Un mur.',
    map: 'Plan des murs',
    sameWay: 'Vous voyez tous les deux la grille dans le même sens.',
  },
};

const DIRS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const DIR_KEYS = ['N', 'E', 'S', 'W'];

function grid(n, v) {
  return Array.from({ length: n }, () => Array(n).fill(v));
}

/** true if moving from (x,y) in dir is blocked (by a wall or the edge). */
export function blocked(d, x, y, dir) {
  switch (dir) {
    case 'E': return x >= d.n - 1 || d.east[y][x];
    case 'W': return x <= 0 || d.east[y][x - 1];
    case 'S': return y >= d.n - 1 || d.south[y][x];
    case 'N': return y <= 0 || d.south[y - 1][x];
    default: return true;
  }
}

function openWall(east, south, x, y, dir) {
  if (dir === 'E') east[y][x] = false;
  if (dir === 'W') east[y][x - 1] = false;
  if (dir === 'S') south[y][x] = false;
  if (dir === 'N') south[y - 1][x] = false;
}

function bfs(d, start) {
  const dist = grid(d.n, -1);
  const prev = grid(d.n, null);
  dist[start[1]][start[0]] = 0;
  const q = [start];
  while (q.length) {
    const [x, y] = q.shift();
    for (const dir of DIR_KEYS) {
      if (blocked(d, x, y, dir)) continue;
      const nx = x + DIRS[dir][0];
      const ny = y + DIRS[dir][1];
      if (dist[ny][nx] >= 0) continue;
      dist[ny][nx] = dist[y][x] + 1;
      prev[ny][nx] = [x, y, dir];
      q.push([nx, ny]);
    }
  }
  return { dist, prev };
}

function generate(rng, level) {
  const n = [4, 5, 6][level];
  const east = grid(n, true);
  const south = grid(n, true);
  const start = rng.pick([[0, 0], [n - 1, 0], [0, n - 1], [n - 1, n - 1]]);

  // Recursive backtracker → a "perfect" maze.
  const seen = grid(n, false);
  const stack = [start];
  seen[start[1]][start[0]] = true;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const opts = DIR_KEYS.filter((dir) => {
      const nx = x + DIRS[dir][0];
      const ny = y + DIRS[dir][1];
      return nx >= 0 && ny >= 0 && nx < n && ny < n && !seen[ny][nx];
    });
    if (!opts.length) {
      stack.pop();
      continue;
    }
    const dir = rng.pick(opts);
    openWall(east, south, x, y, dir);
    const nx = x + DIRS[dir][0];
    const ny = y + DIRS[dir][1];
    seen[ny][nx] = true;
    stack.push([nx, ny]);
  }

  const d = { n, east, south, start, exit: null, resetOnBump: level > 0 };

  // A few loops on harder levels, so there's more than one way through.
  for (let k = 0; k < level; k++) {
    for (let tries = 0; tries < 20; tries++) {
      const x = rng.int(0, n - 1);
      const y = rng.int(0, n - 1);
      const dir = rng.pick(DIR_KEYS);
      const nx = x + DIRS[dir][0];
      const ny = y + DIRS[dir][1];
      if (nx < 0 || ny < 0 || nx >= n || ny >= n || !blocked(d, x, y, dir)) continue;
      openWall(east, south, x, y, dir);
      break;
    }
  }

  // Exit = the cell farthest from the start.
  const { dist } = bfs(d, start);
  let best = -1;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (dist[y][x] > best) {
        best = dist[y][x];
        d.exit = [x, y];
      }
    }
  }
  return d;
}

function answer(d) {
  const { prev } = bfs(d, d.start);
  const moves = [];
  let [x, y] = d.exit;
  while (prev[y][x]) {
    const [px, py, dir] = prev[y][x];
    moves.unshift(dir);
    x = px;
    y = py;
  }
  return moves;
}

/** Simulates a list of moves; true if the exit is reached. */
function check(d, moves) {
  let [x, y] = d.start;
  for (const dir of moves) {
    if (blocked(d, x, y, dir)) {
      const edge = (dir === 'E' && x >= d.n - 1) || (dir === 'W' && x <= 0)
        || (dir === 'S' && y >= d.n - 1) || (dir === 'N' && y <= 0);
      if (!edge && d.resetOnBump) [x, y] = d.start;
      continue;
    }
    x += DIRS[dir][0];
    y += DIRS[dir][1];
    if (x === d.exit[0] && y === d.exit[1]) return true;
  }
  return false;
}

const C = 10; // svg units per cell

function board(d, children) {
  const size = d.n * C;
  return s('svg', { viewBox: `-1.5 -1.5 ${size + 3} ${size + 3}`, class: 'maze-svg' },
    Array.from({ length: d.n * d.n }, (_, i) => s('rect', {
      x: (i % d.n) * C + 0.6,
      y: Math.floor(i / d.n) * C + 0.6,
      width: C - 1.2,
      height: C - 1.2,
      rx: 1.5,
      class: 'maze-tile',
    })),
    children);
}

function startMark(d) {
  return s('circle', {
    cx: d.start[0] * C + C / 2, cy: d.start[1] * C + C / 2, r: 3.2, class: 'maze-start',
  });
}

export default {
  id: 'maze',
  name: 'Dark maze',
  flavor: [
    { en: ['The Hedge Maze', 'Fog has rolled over the garden maze. You can barely see your own feet.'],
      fr: ['Le Labyrinthe de haies', 'Le brouillard a envahi le labyrinthe du jardin. Tu vois à peine tes pieds.'] },
    { en: ['The Cellar', 'The cellar lamp went out. Somewhere in the dark there is a door.'],
      fr: ['La Cave', 'La lampe de la cave s\'est éteinte. Quelque part dans le noir, il y a une porte.'] },
    { en: ['The Mirror Hall', 'Mirrors everywhere. Which way is a corridor and which is a reflection?'],
      fr: ['La Galerie des glaces', 'Des miroirs partout. Lequel est un couloir, lequel est un reflet ?'] },
  ],
  generate,
  answer,
  check,
  solverHint: (d) => tr(T).solver(d.resetOnBump),
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    let pos = [...d.start];
    const token = s('circle', { r: 3.4, class: 'maze-token' });
    const svg = board(d, [startMark(d), token]);
    const place = () => {
      token.setAttribute('cx', pos[0] * C + C / 2);
      token.setAttribute('cy', pos[1] * C + C / 2);
    };
    place();
    let done = false;

    function move(dir) {
      if (done) return;
      audio.unlock();
      const [x, y] = pos;
      if (blocked(d, x, y, dir)) {
        const nx = x + DIRS[dir][0];
        const ny = y + DIRS[dir][1];
        const edge = nx < 0 || ny < 0 || nx >= d.n || ny >= d.n;
        audio.fail();
        shake(svg);
        if (edge) ctx.toast(tr(T).outer);
        else if (d.resetOnBump) {
          pos = [...d.start];
          ctx.toast(tr(T).bonkReset);
        } else ctx.toast(tr(T).bonk);
        place();
        return;
      }
      audio.click();
      pos = [x + DIRS[dir][0], y + DIRS[dir][1]];
      place();
      if (pos[0] === d.exit[0] && pos[1] === d.exit[1]) {
        done = true;
        ctx.solve();
      }
    }

    // Swipe on the board, arrow keys on desktop.
    let t0 = null;
    svg.addEventListener('touchstart', (e) => { t0 = e.touches[0]; }, { passive: true });
    svg.addEventListener('touchend', (e) => {
      if (!t0) return;
      const t1 = e.changedTouches[0];
      const dx = t1.clientX - t0.clientX;
      const dy = t1.clientY - t0.clientY;
      t0 = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N'));
    });
    const onKey = (e) => {
      const dir = { ArrowUp: 'N', ArrowDown: 'S', ArrowLeft: 'W', ArrowRight: 'E' }[e.key];
      if (dir) {
        e.preventDefault();
        move(dir);
      }
    };
    window.addEventListener('keydown', onKey);
    ctx.onCleanup(() => window.removeEventListener('keydown', onKey));

    const btn = (dir, label) => h('button', { class: `dpad-btn dpad-${dir}`, onclick: () => move(dir), 'aria-label': dir }, label);
    return h('div', { class: 'puzzle maze' },
      svg,
      h('div', { class: 'dpad' }, btn('N', '▲'), btn('W', '◀'), btn('E', '▶'), btn('S', '▼')));
  },

  renderGuide(d) {
    const walls = [];
    for (let y = 0; y < d.n; y++) {
      for (let x = 0; x < d.n; x++) {
        if (x < d.n - 1 && d.east[y][x]) {
          walls.push(s('line', { x1: (x + 1) * C, y1: y * C, x2: (x + 1) * C, y2: (y + 1) * C, class: 'maze-wall' }));
        }
        if (y < d.n - 1 && d.south[y][x]) {
          walls.push(s('line', { x1: x * C, y1: (y + 1) * C, x2: (x + 1) * C, y2: (y + 1) * C, class: 'maze-wall' }));
        }
      }
    }
    const size = d.n * C;
    const ex = d.exit[0] * C + C / 2;
    const ey = d.exit[1] * C + C / 2;
    return note(
      h('h3', {}, tr(T).map),
      board(d, [
        s('rect', { x: 0, y: 0, width: size, height: size, class: 'maze-border' }),
        walls,
        startMark(d),
        s('text', { x: ex, y: ey + 2.6, class: 'maze-exit', 'text-anchor': 'middle' }, '★'),
      ]),
      h('p', { class: 'small' }, tr(T).sameWay),
    );
  },
};
