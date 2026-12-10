// The etching board (real time, connected phones only): a drawing toy with
// two knobs, one on each phone. The solver's knob moves the stylus left and
// right, the guide's up and down. The solver knows the drawing to trace (the
// dots to join, in order); the guide sees the cracks in the glass the stylus
// must never touch. The solver's phone moves the stylus.
import { h, s, shake } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { range } from '../rng.js';
import { tr } from '../i18n.js';
import { needsLink, sendTo, listen, dpad, STEP } from './live.js';

const T = {
  en: {
    solver: 'You turn the left–right knob, your partner turns the up–down knob. You can see the dots to join, in order; your partner sees the cracks in the glass the stylus must never touch. Draw together!',
    guide: 'You turn the up–down knob, your partner turns the left–right knob. You can see the cracks in the glass the stylus must never touch; your partner knows which dots to join, in order. Draw together!',
    yourKnob: 'Your knob',
    board: 'The board',
    next: (n) => `Next dot: ${n}`,
    crack: 'Crack! The stylus slipped into a crack. Back to the last dot.',
    dot: (n) => `Dot ${n} reached!`,
    done: 'The drawing is finished!',
    edge: 'The stylus is at the edge of the board.',
    solverNote: 'The numbered dots are the drawing: join them in order. Only your partner can see the cracks.',
    guideNote: 'The dark marks are cracks: keep the stylus away from them. Only your partner can see the dots to join; the ✦ marks where the stylus starts.',
  },
  fr: {
    solver: 'Tu tournes le bouton gauche–droite, ton partenaire le bouton haut–bas. Tu vois les points à relier, dans l\'ordre ; ton partenaire voit les fêlures de la vitre que le stylet ne doit jamais toucher. Dessinez ensemble !',
    guide: 'Tu tournes le bouton haut–bas, ton partenaire le bouton gauche–droite. Tu vois les fêlures de la vitre que le stylet ne doit jamais toucher ; ton partenaire sait quels points relier, dans l\'ordre. Dessinez ensemble !',
    yourKnob: 'Ton bouton',
    board: 'L\'ardoise',
    next: (n) => `Prochain point : ${n}`,
    crack: 'Crac ! Le stylet a glissé dans une fêlure. Retour au dernier point.',
    dot: (n) => `Point ${n} atteint !`,
    done: 'Le dessin est fini !',
    edge: 'Le stylet est au bord de l\'ardoise.',
    solverNote: 'Les points numérotés forment le dessin : relie-les dans l\'ordre. Seul ton partenaire voit les fêlures.',
    guideNote: 'Les marques sombres sont des fêlures : garde le stylet loin d\'elles. Seul ton partenaire voit les points à relier ; le ✦ montre où part le stylet.',
  },
};

/** Shortest path (list of cells) from a to b avoiding holes, or null. */
function path(w, holes, a, b) {
  const prev = new Map([[a, -1]]);
  const queue = [a];
  while (queue.length) {
    const c = queue.shift();
    if (c === b) break;
    for (const [dx, dy] of Object.values(STEP)) {
      const x = (c % w) + dx;
      const y = Math.floor(c / w) + dy;
      const n = y * w + x;
      if (x < 0 || y < 0 || x >= w || y >= w || holes.has(n) || prev.has(n)) continue;
      prev.set(n, c);
      queue.push(n);
    }
  }
  if (!prev.has(b)) return null;
  const out = [];
  for (let c = b; c !== -1; c = prev.get(c)) out.unshift(c);
  return out;
}

const manhattan = (w, a, b) => Math.abs((a % w) - (b % w)) + Math.abs(Math.floor(a / w) - Math.floor(b / w));

function generate(rng, level) {
  const w = [6, 7, 8][level];
  const nChecks = [3, 4, 5][level];
  const nHoles = Math.round(w * w * [0.16, 0.19, 0.22][level]);
  const detours = [1, 2, 2][level];
  for (;;) {
    const cells = rng.shuffle(range(w * w));
    const holes = new Set(cells.slice(0, nHoles));
    const free = cells.slice(nHoles);
    const pts = [free[0]];
    for (const c of free.slice(1)) {
      if (pts.length > nChecks) break;
      const m = manhattan(w, c, pts[pts.length - 1]);
      if (m >= 3 && m <= w && !pts.includes(c)) pts.push(c);
    }
    if (pts.length <= nChecks) continue;
    let ok = true;
    let longer = 0;
    let total = 0;
    for (let i = 1; i < pts.length && ok; i++) {
      const p = path(w, holes, pts[i - 1], pts[i]);
      if (!p) ok = false;
      else {
        total += p.length - 1;
        if (p.length - 1 > manhattan(w, pts[i - 1], pts[i])) longer++;
      }
    }
    if (!ok || longer < detours || total > [24, 34, 44][level]) continue;
    return { w, start: pts[0], checks: pts.slice(1), holes: [...holes].sort((a, b) => a - b) };
  }
}

/** Moves the stylus one step; returns the new cell, or -1 off the board. */
function stepFrom(w, c, dir) {
  const [dx, dy] = STEP[dir];
  const x = (c % w) + dx;
  const y = Math.floor(c / w) + dy;
  return x < 0 || y < 0 || x >= w || y >= w ? -1 : y * w + x;
}

function answer(d) {
  const holes = new Set(d.holes);
  const moves = [];
  [d.start, ...d.checks].reduce((a, b) => {
    const p = path(d.w, holes, a, b);
    p.slice(1).forEach((c, i) => {
      const diff = c - p[i];
      moves.push(diff === 1 ? 'R' : diff === -1 ? 'L' : diff === d.w ? 'D' : 'U');
    });
    return b;
  });
  return moves;
}

/** Plays moves (a crack sends the stylus back to the last dot reached). */
function play(d, moves) {
  const holes = new Set(d.holes);
  let pos = d.start;
  let next = 0;
  for (const m of moves) {
    const c = stepFrom(d.w, pos, m);
    if (c < 0) continue;
    if (holes.has(c)) pos = next ? d.checks[next - 1] : d.start;
    else {
      pos = c;
      if (pos === d.checks[next]) next++;
    }
    if (next === d.checks.length) break;
  }
  return next;
}

const check = (d, moves) => play(d, moves) === d.checks.length;

const C = 10;
const at = (d, c) => [(c % d.w) * C + C / 2, Math.floor(c / d.w) * C + C / 2];

function render(d, ctx, me) {
  const L = tr(T);
  const owner = me === 's';
  const holes = new Set(d.holes);
  let pos = d.start;
  let next = 0;
  let trail = [d.start];
  let done = false;

  const size = d.w * C;
  const svg = s('svg', { viewBox: `-3 -3 ${size + 6} ${size + 6}`, class: 'etch-board' },
    s('rect', { x: -3, y: -3, width: size + 6, height: size + 6, rx: 6, class: 'etch-frame' }),
    s('rect', { x: 0, y: 0, width: size, height: size, rx: 2, class: 'etch-glass' }));
  range(d.w * d.w).forEach((c) => {
    const [x, y] = at(d, c);
    svg.append(s('circle', { cx: x, cy: y, r: 0.5, class: 'etch-grain' }));
  });
  const [sx, sy] = at(d, d.start);
  svg.append(s('text', { x: sx, y: sy + 2, class: 'etch-start', 'text-anchor': 'middle' }, '✦'));
  if (owner) {
    d.checks.forEach((c, i) => {
      const [x, y] = at(d, c);
      svg.append(s('g', { class: 'etch-dot', 'data-i': i },
        s('circle', { cx: x, cy: y, r: 3.4 }),
        s('text', { x, y: y + 1.6, 'text-anchor': 'middle' }, String(i + 1))));
    });
  } else {
    d.holes.forEach((c) => {
      const [x, y] = at(d, c);
      svg.append(s('path', { d: `M${x - 3.4} ${y - 2.6} L${x - 0.6} ${y + 0.4} L${x + 0.8} ${y - 1.4} L${x + 3.4} ${y + 2.8} M${x - 0.6} ${y + 0.4} L${x - 1.8} ${y + 3.2}`, class: 'etch-crack' }));
    });
  }
  const line = s('polyline', { class: 'etch-line', points: '' });
  const stylus = s('circle', { r: 1.8, class: 'etch-stylus' });
  svg.append(line, stylus);
  const status = h('p', { class: 'etch-status' }, owner ? L.next(1) : '');

  const paint = () => {
    line.setAttribute('points', trail.map((c) => at(d, c).join(',')).join(' '));
    const [x, y] = at(d, pos);
    stylus.setAttribute('cx', x);
    stylus.setAttribute('cy', y);
    if (owner) {
      svg.querySelectorAll('.etch-dot').forEach((g, i) => {
        g.classList.toggle('reached', i < next);
        g.classList.toggle('cur', i === next && !done);
      });
    }
  };
  let holdUntil = 0;
  const say = (msg, hold) => {
    if (!hold && Date.now() < holdUntil) return;
    status.textContent = msg;
    if (hold) holdUntil = Date.now() + 2200;
  };
  const show = (ev) => {
    paint();
    if (ev === 'crack') {
      audio.fail();
      shake(svg);
      say(L.crack, true);
    } else if (ev === 'dot') {
      audio.chime(523 + next * 90);
      say(next === d.checks.length ? L.done : L.dot(next), true);
    } else if (ev === 'win') {
      audio.success();
      say(L.done, true);
    } else if (ev === 'edge') say(L.edge, true);
    else if (owner && !done) say(L.next(next + 1));
  };

  // ---- the stylus, moved by the solver's phone ----
  const broadcast = (ev = null) => sendTo(ctx, { pos, trail, next, ev });
  const move = (dir) => {
    if (done) return;
    const c = stepFrom(d.w, pos, dir);
    let ev = null;
    if (c < 0) ev = 'edge';
    else if (holes.has(c)) {
      ev = 'crack';
      pos = next ? d.checks[next - 1] : d.start;
      trail = [pos];
      ctx.mistake();
    } else {
      pos = c;
      trail.push(c);
      if (pos === d.checks[next]) {
        next++;
        ev = 'dot';
        trail = [pos];
      }
    }
    if (next === d.checks.length) {
      done = true;
      ev = 'win';
      setTimeout(() => ctx.solve(), 900);
    }
    if (ev !== 'crack' && ev !== 'edge' && ev !== 'win' && ev !== 'dot') audio.click();
    show(ev);
    broadcast(ev);
  };
  const press = (dir) => {
    audio.unlock();
    if (owner) move(dir);
    else sendTo(ctx, { mv: dir });
  };

  listen(ctx, (m) => {
    if (owner) {
      if (m.mv) move(m.mv);
      if (m.sync) broadcast();
      return;
    }
    if (m.pos == null) return;
    pos = m.pos;
    trail = m.trail;
    next = m.next;
    if (m.ev === 'win') done = true;
    if (m.ev === 'dot' || m.ev === 'win') audio.chime(523 + next * 90);
    show(m.ev === 'dot' ? null : m.ev);
    if (m.ev === 'dot') say(L.dot(next), true);
  });
  const hello = () => (owner ? broadcast() : sendTo(ctx, { sync: 1 }));
  const offline = needsLink(ctx, hello);
  setTimeout(hello, 0);
  paint();

  return h('div', { class: 'puzzle etch' }, offline,
    h('div', { class: 'etch-wrap' }, svg), status,
    h('p', { class: 'small center' }, L.yourKnob),
    dpad(owner ? ['L', 'R'] : ['U', 'D'], press),
    note(h('p', { class: 'small' }, owner ? L.solverNote : L.guideNote)));
}

export default {
  id: 'etch',
  name: 'The etching board',
  realtime: true,
  flavor: [
    { en: ['The Playroom', 'A big red drawing toy sits on the rug, its two white knobs worn smooth by little hands.'],
      fr: ['La Salle de jeux', 'Une grande ardoise magique rouge est posée sur le tapis, ses deux boutons blancs usés par des petites mains.'] },
    { en: ['The Engraver\'s Workshop', 'A cracked glass plate in a brass frame. The engraving tool is driven by two cranks.'],
      fr: ['L\'Atelier du graveur', 'Une plaque de verre fêlée dans un cadre de laiton. Le burin est mené par deux manivelles.'] },
    { en: ['The Attic', 'Under a dust sheet: an old drawing machine with one knob on each side. The glass has seen better days.'],
      fr: ['Le Grenier', 'Sous un drap : une vieille machine à dessiner, un bouton de chaque côté. La vitre a connu des jours meilleurs.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Moves: ${answer(d).join(' ')} (L/R on the solver's knob, U/D on the guide's).`,
  check,
  _play: play,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,
  renderSolver: (d, ctx) => render(d, ctx, 's'),
  renderGuide: (d, ctx) => render(d, ctx, 'g'),
};
