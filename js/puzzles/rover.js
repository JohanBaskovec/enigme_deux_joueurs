// The night watch (real time, connected phones only): the solver drives a
// lantern-bearer through a dark maze without seeing anything; the guide
// watches the maze live, with ghosts patrolling back and forth, and calls the
// moves ("up… wait… now left!"). The solver's phone runs the simulation and
// streams it to the guide.
import { h, s, shake } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { range } from '../rng.js';

const T = {
  en: {
    solver: 'It\'s pitch dark. Your partner sees the maze and the ghosts that roam it. Move one step at a time as they tell you, and reach the door.',
    guide: 'You see the maze live: the lantern is your partner, the ghosts patrol back and forth. Guide your partner to the door. If a ghost touches the lantern, it goes back to the start.',
    needsLink: 'This room happens in real time: it needs the two phones connected.',
    reconnect: 'Reconnect the phones',
    waiting: 'Waiting for your partner\'s lantern…',
    bump: 'Bump! A wall.',
    caught: 'A ghost! Your lantern blows out… back to the start.',
    chill: 'You feel a chill…',
    steps: (n) => `Steps: ${n}`,
    up: 'Up', down: 'Down', left: 'Left', right: 'Right',
    map: 'The maze',
    note: 'The lantern is your partner, the door is the way out. Ghosts can\'t go through walls either.',
  },
  fr: {
    solver: 'Il fait nuit noire. Ton partenaire voit le labyrinthe et les fantômes qui y rôdent. Avance d\'une case à la fois selon ses indications, jusqu\'à la porte.',
    guide: 'Tu vois le labyrinthe en direct : la lanterne, c\'est ton partenaire, et les fantômes font des allers-retours. Guide ton partenaire jusqu\'à la porte. Si un fantôme touche la lanterne, elle retourne au départ.',
    needsLink: 'Cette salle se joue en temps réel : il faut que les deux téléphones soient connectés.',
    reconnect: 'Reconnecter les téléphones',
    waiting: 'En attente de la lanterne de ton partenaire…',
    bump: 'Bong ! Un mur.',
    caught: 'Un fantôme ! Ta lanterne s\'éteint… retour au départ.',
    chill: 'Tu sens un frisson…',
    steps: (n) => `Pas : ${n}`,
    up: 'Haut', down: 'Bas', left: 'Gauche', right: 'Droite',
    map: 'Le labyrinthe',
    note: 'La lanterne, c\'est ton partenaire ; la porte, c\'est la sortie. Les fantômes ne traversent pas les murs non plus.',
  },
};

const DIRS = { N: [0, -1, 1, 4], E: [1, 0, 2, 8], S: [0, 1, 4, 1], W: [-1, 0, 8, 2] }; // dx, dy, bit, opposite bit

function neighbours(n, open, c) {
  const x = c % n;
  const y = Math.floor(c / n);
  return Object.values(DIRS).filter(([dx, dy, bit]) => open[c] & bit).map(([dx, dy]) => (y + dy) * n + x + dx);
}

function shortest(n, open, from, to) {
  const prev = new Map([[from, -1]]);
  const queue = [from];
  while (queue.length) {
    const c = queue.shift();
    if (c === to) break;
    for (const nb of neighbours(n, open, c)) {
      if (!prev.has(nb)) {
        prev.set(nb, c);
        queue.push(nb);
      }
    }
  }
  const path = [];
  for (let c = to; c !== -1; c = prev.get(c)) path.unshift(c);
  return path;
}

function generate(rng, level) {
  const n = [5, 6, 7][level];
  const nGhosts = [1, 1, 2][level];
  const tick = [950, 800, 700][level];
  const routeLen = [4, 5, 5][level];
  for (;;) {
    // A perfect maze (randomized DFS), then a few walls knocked through.
    const open = Array(n * n).fill(0);
    const seen = new Set([0]);
    const stack = [0];
    while (stack.length) {
      const c = stack[stack.length - 1];
      const x = c % n;
      const y = Math.floor(c / n);
      const opts = rng.shuffle(Object.values(DIRS)).filter(([dx, dy]) => {
        const nx = x + dx;
        const ny = y + dy;
        return nx >= 0 && ny >= 0 && nx < n && ny < n && !seen.has(ny * n + nx);
      });
      if (!opts.length) {
        stack.pop();
        continue;
      }
      const [dx, dy, bit, opp] = opts[0];
      const nc = (y + dy) * n + x + dx;
      open[c] |= bit;
      open[nc] |= opp;
      seen.add(nc);
      stack.push(nc);
    }
    for (let k = 0; k < n; k++) {
      const c = rng.int(0, n * n - 1);
      const [dx, dy, bit, opp] = rng.pick(Object.values(DIRS));
      const x = (c % n) + dx;
      const y = Math.floor(c / n) + dy;
      if (x >= 0 && y >= 0 && x < n && y < n) {
        open[c] |= bit;
        open[y * n + x] |= opp;
      }
    }
    const start = (n - 1) * n + rng.int(0, n - 1);
    const exit = rng.int(0, n - 1);
    const path = shortest(n, open, start, exit);
    if (path.length < n + 1) continue;
    // Ghost routes: short corridors that cross the way out (1 or 2 squares in
    // common), so the lantern has to time its passage.
    const ghosts = [];
    for (let tries = 0; tries < 200 && ghosts.length < nGhosts; tries++) {
      let c = rng.pick(path.slice(2, -2));
      const route = [c];
      while (route.length < routeLen) {
        const next = rng.shuffle(neighbours(n, open, c)).find((nb) => !route.includes(nb) && nb !== start && nb !== exit);
        if (next === undefined) break;
        route.push(next);
        c = next;
      }
      const common = route.filter((r) => path.includes(r)).length;
      const clash = ghosts.some((g) => g.some((r) => route.includes(r)));
      if (route.length === routeLen && common <= 2 && !clash) ghosts.push(route);
    }
    if (ghosts.length < nGhosts) continue;
    return { n, open, start, exit, ghosts, tick };
  }
}

/** Where each ghost is at a given tick (they go back and forth). */
export function ghostCells(d, k) {
  return d.ghosts.map((route) => {
    const period = 2 * (route.length - 1);
    const i = k % period;
    return route[i < route.length ? i : period - i];
  });
}

const MOVES = { up: 'N', down: 'S', left: 'W', right: 'E' };

function answer(d) {
  const path = shortest(d.n, d.open, d.start, d.exit);
  return path.slice(1).map((c, i) => {
    const diff = c - path[i];
    return diff === -d.n ? 'up' : diff === d.n ? 'down' : diff === 1 ? 'right' : 'left';
  });
}

/** Ignoring the ghosts: does this list of moves reach the door? */
function check(d, moves) {
  let c = d.start;
  for (const m of moves) {
    const [dx, dy, bit] = DIRS[MOVES[m]];
    if (!(d.open[c] & bit)) continue;
    c += dy * d.n + dx;
  }
  return c === d.exit;
}

export default {
  id: 'rover',
  name: 'The night watch',
  realtime: true,
  flavor: [
    { en: ['The Haunted Cellar', 'Your candle gutters out at the bottom of the stairs. Something cold drifts between the barrels.'],
      fr: ['La Cave hantée', 'Ta bougie s\'éteint en bas de l\'escalier. Quelque chose de froid flotte entre les tonneaux.'] },
    { en: ['The Hedge Maze', 'A moonless night in the garden maze. Pale shapes glide along the hedges.'],
      fr: ['Le Labyrinthe de haies', 'Une nuit sans lune dans le labyrinthe du jardin. Des formes pâles glissent le long des haies.'] },
    { en: ['The Catacombs', 'Narrow tunnels, total darkness, and a faint wailing somewhere ahead.'],
      fr: ['Les Catacombes', 'Des tunnels étroits, le noir complet, et une plainte lointaine quelque part devant.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Without ghosts: ${answer(d).join(', ')}`,
  check,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    const L = tr(T);
    const link = ctx.link;
    const status = h('p', { class: 'rover-status' }, '');
    const lamp = h('div', { class: 'rover-lamp' }, '🏮');
    const steps = h('p', { class: 'small center' });
    let pos = d.start;
    let count = 0;
    let k = 0;
    let done = false;
    let holdUntil = 0; // keep "bump" / "caught" readable for a moment
    const say = (msg, hold = false) => {
      if (!hold && Date.now() < holdUntil) return;
      status.textContent = msg;
      if (hold) holdUntil = Date.now() + 2000;
    };
    const broadcast = (ev = null) => link && link.send({ r: pos, g: ghostCells(d, k), ev });
    const caught = () => ghostCells(d, k).includes(pos);
    const chill = () => {
      const x = pos % d.n;
      const y = Math.floor(pos / d.n);
      return ghostCells(d, k).some((g) => Math.abs((g % d.n) - x) + Math.abs(Math.floor(g / d.n) - y) === 1);
    };
    const afterChange = (ev) => {
      if (caught()) {
        audio.fail();
        ctx.mistake();
        shake(lamp);
        pos = d.start;
        say(L.caught, true);
        ev = 'caught';
      } else if (ev !== 'bump') say(chill() ? L.chill : '');
      lamp.classList.toggle('cold', chill());
      steps.textContent = L.steps(count);
      broadcast(ev);
      if (pos === d.exit && !done) {
        done = true;
        broadcast('win');
        setTimeout(() => ctx.solve(), 300);
      }
    };
    const move = (m) => {
      if (done) return;
      audio.unlock();
      if (!link || !link.connected()) {
        say(L.needsLink, true);
        return;
      }
      const [dx, dy, bit] = DIRS[MOVES[m]];
      count++;
      if (!(d.open[pos] & bit)) {
        audio.click();
        shake(lamp);
        say(L.bump, true);
        afterChange('bump');
        return;
      }
      audio.click();
      pos += dy * d.n + dx;
      afterChange(null);
    };
    const timer = setInterval(() => {
      if (done || !link || !link.connected()) return;
      k++;
      afterChange(null);
    }, d.tick);
    ctx.onCleanup(() => clearInterval(timer));
    const btn = (m, label, cls) => h('button', { class: `btn pad-${cls}`, onclick: () => move(m) }, label);
    const pad = h('div', { class: 'rover-pad' },
      btn('up', `↑ ${L.up}`, 'up'), btn('left', `← ${L.left}`, 'left'), btn('right', `${L.right} →`, 'right'), btn('down', `↓ ${L.down}`, 'down'));
    const offline = h('div', { class: 'note needs-link' }, h('p', {}, L.needsLink),
      ctx.reconnect && h('button', { class: 'btn primary', onclick: ctx.reconnect }, L.reconnect));
    const refresh = () => { offline.hidden = !!(link && link.connected()); };
    refresh();
    if (link) ctx.onCleanup(link.onStatus(refresh));
    const onKey = (e) => {
      const m = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
      if (m) {
        e.preventDefault();
        move(m);
      }
    };
    window.addEventListener('keydown', onKey);
    ctx.onCleanup(() => window.removeEventListener('keydown', onKey));
    steps.textContent = L.steps(0);
    setTimeout(() => broadcast(), 0);
    return h('div', { class: 'puzzle rover' }, offline, h('div', { class: 'rover-dark' }, lamp, status), steps, pad);
  },

  renderGuide(d, ctx) {
    const L = tr(T);
    const link = ctx.link;
    const C = 10;
    const size = d.n * C;
    const svg = s('svg', { viewBox: `-2 -2 ${size + 4} ${size + 4}`, class: 'rover-map' },
      s('rect', { x: 0, y: 0, width: size, height: size, class: 'rover-floor' }));
    range(d.n * d.n).forEach((c) => {
      const x = (c % d.n) * C;
      const y = Math.floor(c / d.n) * C;
      const wall = (x1, y1, x2, y2) => svg.append(s('line', { x1, y1, x2, y2, class: 'rover-wall' }));
      if (!(d.open[c] & 1)) wall(x, y, x + C, y);
      if (!(d.open[c] & 8)) wall(x, y, x, y + C);
      if (c % d.n === d.n - 1 && !(d.open[c] & 2)) wall(x + C, y, x + C, y + C);
      if (Math.floor(c / d.n) === d.n - 1 && !(d.open[c] & 4)) wall(x, y + C, x + C, y + C);
    });
    const at = (c) => [(c % d.n) * C + C / 2, Math.floor(c / d.n) * C + C / 2];
    const [ex, ey] = at(d.exit);
    svg.append(s('text', { x: ex, y: ey + 2.6, class: 'rover-token', 'text-anchor': 'middle' }, '🚪'));
    const ghosts = d.ghosts.map(() => s('text', { class: 'rover-token ghost', 'text-anchor': 'middle' }, '👻'));
    const lantern = s('text', { class: 'rover-token lantern', 'text-anchor': 'middle' }, '🏮');
    svg.append(...ghosts, lantern);
    const place = (el, c) => {
      const [x, y] = at(c);
      el.setAttribute('x', x);
      el.setAttribute('y', y + 2.6);
    };
    place(lantern, d.start);
    ghostCells(d, 0).forEach((c, i) => place(ghosts[i], c));
    const status = h('p', { class: 'small' }, link && link.connected() ? L.waiting : L.needsLink);
    if (link) {
      let holdUntil = 0;
      ctx.onCleanup(link.on((m) => {
        place(lantern, m.r);
        m.g.forEach((c, i) => ghosts[i] && place(ghosts[i], c));
        if (m.ev === 'caught' || m.ev === 'bump') {
          status.textContent = m.ev === 'caught' ? L.caught : L.bump;
          holdUntil = Date.now() + 2000;
        } else if (Date.now() > holdUntil) status.textContent = '';
        if (m.ev === 'caught') audio.fail();
      }));
      ctx.onCleanup(link.onStatus(() => { if (!link.connected()) status.textContent = L.needsLink; }));
    }
    return note(h('h3', {}, L.map), svg, status, h('p', { class: 'small' }, L.note));
  },
};
