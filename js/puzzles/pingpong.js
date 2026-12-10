// The ping-pong table (real time, cooperative): keep a rally going. Each phone
// is one end of the table, and the lamp only lights the end near the bat, so
// the ball comes out of the dark. Whoever hits it sees where it will arrive
// and calls it out: "your left!" Each phone runs the ball while it is on its
// own half and hands it over at the net.
import { h, s } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { needsLink, sendTo, listen } from './live.js';

const BAT_Y = 90;
const BALL_R = 2.4;

const T = {
  en: {
    hint: (n) => `A friendly game: keep the ball going back and forth ${n} times in a row. The lamp only lights your end of the table, so the ball comes out of the dark. When you hit it, you can see where it will arrive: tell your partner! Slide your finger on the table to move your bat.`,
    serve: 'Tap the table to serve',
    theirServe: 'Your partner serves…',
    rally: (k, n) => `Rally: ${k} / ${n}`,
    miss: 'Missed! Start again.',
    partnerMiss: 'Your partner missed. Start again.',
    done: 'What a rally!',
    arrive: 'It will arrive at their end:',
    theirLeft: 'their left',
    theirRight: 'their right',
    middle: 'middle',
    note: 'Call it out every time you hit: left, middle or right. Your partner can only see the ball once it is close.',
  },
  fr: {
    hint: (n) => `Une partie amicale : faites ${n} échanges d'affilée sans rater la balle. La lampe n'éclaire que ton bout de table, alors la balle sort du noir. Quand tu la frappes, tu vois où elle va arriver : dis-le à ton partenaire ! Fais glisser ton doigt sur la table pour bouger ta raquette.`,
    serve: 'Touche la table pour servir',
    theirServe: 'Ton partenaire sert…',
    rally: (k, n) => `Échanges : ${k} / ${n}`,
    miss: 'Raté ! On recommence.',
    partnerMiss: 'Ton partenaire a raté. On recommence.',
    done: 'Quel échange !',
    arrive: 'Elle va arriver de son côté :',
    theirLeft: 'sa gauche',
    theirRight: 'sa droite',
    middle: 'milieu',
    note: 'Annonce-le à chaque frappe : gauche, milieu ou droite. Ton partenaire ne voit la balle que quand elle est tout près.',
  },
};

const LEVELS = [
  { goal: 6, bat: 26, speed: 40, lit: 38 },
  { goal: 8, bat: 22, speed: 45, lit: 45 },
  { goal: 10, bat: 20, speed: 50, lit: 50 },
];

function generate(rng, level) {
  return { ...LEVELS[level], first: rng.pick(['s', 'g']) };
}

const answer = (d) => [d.goal];
const check = (d, v) => Array.isArray(v) && v[0] >= d.goal;

/** Where a ball leaving (x, y) with speed (vx, vy < 0) crosses the far bat line, in the partner's own left-to-right. */
export function arrival(x, y, vx, vy) {
  const t = (y + BAT_Y) / -vy;
  let p = x + vx * t; // unfold the bounces off the side cushions
  const span = 100 - 2 * BALL_R;
  p -= BALL_R;
  p = ((p % (2 * span)) + 2 * span) % (2 * span);
  if (p > span) p = 2 * span - p;
  return 100 - (p + BALL_R); // the partner faces the other way
}

function render(d, ctx, me) {
  const L = tr(T);
  let ball = null; // {x, y, vx, vy} while on my half
  let bat = 50;
  let rally = 0;
  let serving = d.first === me; // my turn to serve
  let aim = null; // where my last hit will arrive (partner's view)
  let done = false;

  const count = h('p', { class: 'pp-count' });
  const status = h('p', { class: 'pp-status' });
  const marker = h('span', { class: 'pp-marker' });
  const aimEl = h('div', { class: 'pp-aim' }, h('div', { class: 'small' }, L.arrive),
    h('div', { class: 'pp-strip' }, marker), h('div', { class: 'pp-ends small' }, h('span', {}, L.theirLeft), h('span', {}, L.middle), h('span', {}, L.theirRight)));
  const ballEl = s('circle', { r: BALL_R, class: 'pp-ball' });
  const batEl = s('rect', { y: BAT_Y, height: 3.4, width: d.bat, rx: 1.7, class: 'pp-bat' });
  const table = s('svg', { viewBox: '0 0 100 100', class: 'pp-table' },
    s('defs', {}, s('linearGradient', { id: `pp-dark-${me}`, x1: 0, y1: 0, x2: 0, y2: 1 },
      s('stop', { offset: '0%', 'stop-color': '#07060f', 'stop-opacity': 1 }),
      s('stop', { offset: '80%', 'stop-color': '#07060f', 'stop-opacity': 0.97 }),
      s('stop', { offset: '100%', 'stop-color': '#07060f', 'stop-opacity': 0 }))),
    s('rect', { x: 0, y: 0, width: 100, height: 100, class: 'pp-top' }),
    s('line', { x1: 50, y1: 0, x2: 50, y2: 100, class: 'pp-mid' }),
    s('line', { x1: 0, y1: 99, x2: 100, y2: 99, class: 'pp-edge' }),
    ballEl, batEl,
    s('rect', { x: 0, y: 0, width: 100, height: d.lit + 6, fill: `url(#pp-dark-${me})` }),
    s('rect', { x: 0, y: 0, width: 100, height: 2.5, class: 'pp-net' }));

  const draw = () => {
    batEl.setAttribute('x', (bat - d.bat / 2).toFixed(2));
    const show = ball && ball.y > d.lit;
    ballEl.style.display = show ? '' : 'none';
    if (ball) { ballEl.setAttribute('cx', ball.x.toFixed(2)); ballEl.setAttribute('cy', ball.y.toFixed(2)); }
    count.textContent = L.rally(rally, d.goal);
    aimEl.style.visibility = aim == null ? 'hidden' : 'visible';
    if (aim != null) marker.style.left = `${aim}%`;
  };
  let holdUntil = 0;
  const say = (msg, ms = 2000) => { status.textContent = msg; holdUntil = Date.now() + ms; };
  const idle = () => {
    if (done || Date.now() < holdUntil) return;
    status.textContent = serving && !ball ? L.serve : (!ball && !aim ? L.theirServe : '');
  };

  const linked = () => !!(ctx.link && ctx.link.connected());
  const serve = () => {
    if (!serving || ball || done || !linked()) return;
    serving = false;
    const vx = (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 16);
    ball = { x: bat, y: BAT_Y - BALL_R - 1, vx, vy: -d.speed };
    aim = arrival(ball.x, ball.y, ball.vx, ball.vy);
    audio.click();
  };
  const win = () => {
    done = true;
    audio.success();
    status.textContent = L.done;
    if (me === 's') setTimeout(() => ctx.solve(), 1200);
    else sendTo(ctx, { win: 1 });
  };

  let last = performance.now();
  const iv = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (ball && !done) {
      const prevY = ball.y;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      if (ball.x < BALL_R) { ball.x = 2 * BALL_R - ball.x; ball.vx = Math.abs(ball.vx); }
      if (ball.x > 100 - BALL_R) { ball.x = 2 * (100 - BALL_R) - ball.x; ball.vx = -Math.abs(ball.vx); }
      const line = BAT_Y - BALL_R;
      if (ball.vy > 0 && prevY <= line && ball.y >= line && Math.abs(ball.x - bat) <= d.bat / 2 + BALL_R) {
        // A return: the further from the middle of the bat, the steeper the angle.
        rally++;
        audio.chime(520 + Math.min(rally, 12) * 40);
        ball.y = line;
        ball.vy = -Math.min(d.speed * 1.35, Math.abs(ball.vy) * 1.03);
        ball.vx = ((ball.x - bat) / (d.bat / 2)) * 48;
        aim = arrival(ball.x, ball.y, ball.vx, ball.vy);
        sendTo(ctx, { hit: rally });
        if (rally >= d.goal) { ball = null; aim = null; win(); }
      } else if (ball.vy < 0 && ball.y <= 0) {
        // Over the net: the partner's phone takes the ball.
        sendTo(ctx, { hand: { x: 100 - ball.x, y: -ball.y, vx: -ball.vx, vy: -ball.vy }, rally });
        ball = null;
      } else if (ball.y > 100 + BALL_R) {
        ball = null;
        rally = 0;
        serving = true;
        audio.fail();
        say(L.miss);
        sendTo(ctx, { miss: 1 });
      }
    }
    draw();
    idle();
  }, 20);
  ctx.onCleanup(() => clearInterval(iv));

  const pointer = (e) => {
    const r = table.getBoundingClientRect();
    bat = Math.max(d.bat / 2, Math.min(100 - d.bat / 2, ((e.clientX - r.left) / r.width) * 100));
  };
  table.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.unlock();
    try { table.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ }
    pointer(e);
    serve();
  });
  table.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') pointer(e); });

  listen(ctx, (m) => {
    if (m.hand && !done) { ball = { ...m.hand }; rally = m.rally; aim = null; }
    if ('hit' in m) { rally = m.hit; aim = null; }
    if (m.miss) { rally = 0; aim = null; serving = false; say(L.partnerMiss); }
    if (m.win && !done) { done = true; ball = null; audio.success(); status.textContent = L.done; if (me === 's') setTimeout(() => ctx.solve(), 1200); }
    if (m.reset) { ball = null; aim = null; rally = 0; serving = me === 's'; }
  });
  // After a (re)connection, start the rally afresh: the solver serves.
  const hello = () => {
    if (me !== 's' || done) return;
    ball = null; aim = null; rally = 0; serving = true;
    sendTo(ctx, { reset: 1 });
  };
  const offline = needsLink(ctx, hello);
  draw();

  return h('div', { class: 'puzzle pingpong' }, offline, count, aimEl, table, status, note(h('p', { class: 'small' }, L.note)));
}

export default {
  id: 'pingpong',
  name: 'The ping-pong table',
  realtime: true,
  flavor: [
    { en: ['The Games Room', 'A ping-pong table under a single swinging lamp. Two bats wait on the net.'],
      fr: ['La Salle de jeux', 'Une table de ping-pong sous une seule lampe qui se balance. Deux raquettes attendent sur le filet.'] },
    { en: ['The Old Gym', 'Dusty wall bars, a squeaky floor, and a table set up for a match. The lights are mostly broken.'],
      fr: ['Le Vieux Gymnase', 'Des espaliers poussiéreux, un parquet qui grince, et une table prête pour un match. La plupart des lampes sont cassées.'] },
    { en: ['The Garden Shed', 'Behind the lawnmower, a folding ping-pong table. A note on it: "Ten in a row and the door opens."'],
      fr: ['La Cabane du jardin', 'Derrière la tondeuse, une table de ping-pong pliante. Un mot dessus : « Dix d\'affilée et la porte s\'ouvre. »'] },
  ],
  generate,
  answer,
  answerText: (d) => `Keep a rally of ${d.goal}`,
  check,
  solverHint: (d) => tr(T).hint(d.goal),
  guideHint: (d) => tr(T).hint(d.goal),
  renderSolver: (d, ctx) => render(d, ctx, 's'),
  renderGuide: (d, ctx) => render(d, ctx, 'g'),
};
