// The tightrope (real time): a little acrobat crosses a rope plank by plank
// (well, step by step). Gusts of wind blow across. The solver sees the
// windsocks (which way each gust blows) and crouches; the guide sees the
// storm clouds (which gusts are big) and leans the acrobat into the wind.
// Each needs the other: a gust needs a lean toward it, a big one a crouch too.
import { h, s, shake } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { needsLink, sendTo, listen } from './live.js';

export const LEAN_MS = 1200;
export const CROUCH_MS = 1000;
const LEVELS = [
  { steps: 12, gusts: 3, big: 1, every: 1.6 },
  { steps: 16, gusts: 5, big: 2, every: 1.5 },
  { steps: 20, gusts: 7, big: 3, every: 1.4 },
];

const T = {
  en: {
    solver: 'The acrobat walks the rope step by step once you press Go. You see the windsocks: which way each gust will blow. Your partner leans the acrobat (into the wind, toward the windsock\'s mast) and sees which gusts are big: for those, you must also crouch. A fall costs a mistake and sends the acrobat back to the last platform.',
    guide: 'Your partner starts the acrobat walking. You lean them left or right: a lean lasts a moment, so press just before the gusty step. Your partner sees which way each gust blows: lean toward where it comes from. You see the storm clouds: those gusts are big, and your partner must also crouch.',
    go: 'Go! 🎪',
    stop: 'Walking…',
    crouch: 'Crouch ⬇️',
    lean: { L: '⬅️ Lean left', R: 'Lean right ➡️' },
    fell: 'Whoops! The acrobat fell into the net.',
    why: { lean: 'They needed to lean into that gust.', wrong: 'They leaned the wrong way!', crouch: 'That big gust needed a crouch too.' },
    step: (k, n) => `Step ${k} / ${n}`,
    ready: 'Ready on the platform.',
    win: 'Across! Take a bow.',
    solverNote: 'A windsock shows where the gust comes from. Agree on a rhythm: "lean left… now!"',
    guideNote: '⛈️ marks the big gusts. A lean lasts about a second: press it as the acrobat is about to step onto the gusty spot.',
  },
  fr: {
    solver: 'L\'acrobate avance sur la corde pas à pas quand tu appuies sur Go. Tu vois les manches à air : de quel côté soufflera chaque rafale. Ton partenaire penche l\'acrobate (face au vent, du côté du mât de la manche à air) et voit quelles rafales sont fortes : pour celles-là, tu dois aussi t\'accroupir. Une chute coûte une vie et ramène l\'acrobate à la dernière plateforme.',
    guide: 'Ton partenaire fait avancer l\'acrobate. Toi, tu le penches à gauche ou à droite : une inclinaison dure un instant, alors appuie juste avant le pas venteux. Ton partenaire voit d\'où souffle chaque rafale : penche du côté d\'où elle vient. Toi, tu vois les nuages d\'orage : ces rafales sont fortes, et ton partenaire doit aussi s\'accroupir.',
    go: 'Go ! 🎪',
    stop: 'En marche…',
    crouch: 'S\'accroupir ⬇️',
    lean: { L: '⬅️ Pencher à gauche', R: 'Pencher à droite ➡️' },
    fell: 'Oups ! L\'acrobate est tombé dans le filet.',
    why: { lean: 'Il fallait pencher face à cette rafale.', wrong: 'Il a penché du mauvais côté !', crouch: 'Cette grosse rafale demandait aussi de s\'accroupir.' },
    step: (k, n) => `Pas ${k} / ${n}`,
    ready: 'Prêt sur la plateforme.',
    win: 'Arrivé ! Une petite révérence.',
    solverNote: 'Une manche à air montre d\'où vient la rafale. Trouvez un rythme : « penche à gauche… maintenant ! »',
    guideNote: '⛈️ marque les grosses rafales. Une inclinaison dure environ une seconde : appuie quand l\'acrobate est sur le point de poser le pied sur le pas venteux.',
  },
};

function generate(rng, level) {
  const cfg = LEVELS[level];
  const mid = cfg.steps / 2;
  for (;;) {
    const spots = rng.sample(range2(2, cfg.steps - 1).filter((k) => k !== mid), cfg.gusts).sort((a, b) => a - b);
    if (spots.some((k, i) => i && k - spots[i - 1] < 2)) continue;
    const bigs = rng.sample(spots, cfg.big);
    const gusts = spots.map((at) => ({ at, from: rng.pick(['L', 'R']), big: bigs.includes(at) }));
    if (gusts.every((g) => g.from === gusts[0].from)) continue;
    return { steps: cfg.steps, mid, every: cfg.every, gusts };
  }
}
function range2(a, b) { const out = []; for (let k = a; k <= b; k++) out.push(k); return out; }

const answer = (d) => d.gusts.map((g) => `${g.at}${g.from}${g.big ? '*' : ''}`);
const check = (d, v) => Array.isArray(v) && v.join() === answer(d).join();

/** Stepping onto `at` with this lean ('L', 'R' or null) and crouch: null if fine, else why they fall. */
export function judge(d, at, lean, crouch) {
  const g = d.gusts.find((x) => x.at === at);
  if (!g) return null;
  if (!lean) return 'lean';
  if (lean !== g.from) return 'wrong';
  if (g.big && !crouch) return 'crouch';
  return null;
}

// The rope, drawn left to right; the acrobat's lean tilts them.
function scene(d, { socks, clouds }) {
  const W = 20 + d.steps * 10;
  const x = (k) => 10 + k * 10;
  const walker = s('g', { class: 'tr-walker' },
    s('line', { x1: -9, y1: -14, x2: 9, y2: -14, class: 'tr-pole' }),
    s('text', { x: 0, y: -2, 'text-anchor': 'middle', class: 'tr-acro' }, '🤸'));
  const VIEW = 90; // about nine steps at a time, following the acrobat
  const world = s('g', { class: 'tr-world' },
    s('rect', { x: 0, y: 0, width: 8, height: 14, class: 'tr-plat' }),
    s('rect', { x: x(d.mid) - 4, y: 0, width: 8, height: 14, class: 'tr-plat' }),
    s('rect', { x: W - 8, y: 0, width: 8, height: 14, class: 'tr-plat' }),
    s('line', { x1: 4, y1: 0, x2: W - 4, y2: 0, class: 'tr-rope' }),
    s('line', { x1: 2, y1: 12, x2: W - 2, y2: 12, class: 'tr-net' }),
    range2(1, d.steps - 1).map((k) => s('g', {},
      s('line', { x1: x(k), y1: -1, x2: x(k), y2: 1.5, class: 'tr-tick' }),
      s('text', { x: x(k), y: 7, 'text-anchor': 'middle', class: 'tr-num' }, String(k)))),
    socks && d.gusts.map((g) => s('g', { transform: `translate(${x(g.at)} -22)` },
      s('line', { x1: 0, y1: -6, x2: 0, y2: 6, class: 'tr-mast' }),
      // The sock streams away from the wind.
      s('path', { d: g.from === 'L' ? 'M0 -6 L8 -4.5 L8 -2.5 L0 -1 Z' : 'M0 -6 L-8 -4.5 L-8 -2.5 L0 -1 Z', class: 'tr-sock' }))),
    clouds && d.gusts.filter((g) => g.big).map((g) => s('text', { x: x(g.at), y: -22, 'text-anchor': 'middle', class: 'tr-cloud' }, '⛈️')),
    walker);
  const svg = s('svg', { viewBox: `0 -34 ${VIEW} 48`, class: 'tr-scene' },
    s('rect', { x: 0, y: -34, width: VIEW, height: 48, class: 'tr-tent' }), world);
  const place = (st) => {
    const off = Math.max(0, Math.min(W - VIEW, x(st.pos) - 25));
    world.style.transform = `translateX(${-off}px)`;
    const lean = st.lean === 'L' ? -18 : st.lean === 'R' ? 18 : 0;
    walker.setAttribute('transform', `translate(${x(st.pos)} 0) rotate(${lean}) scale(1 ${st.crouch ? 0.7 : 1})`);
    walker.classList.toggle('fall', !!st.falling);
  };
  return { svg, place };
}

export default {
  id: 'tightrope',
  name: 'The tightrope',
  realtime: true,
  flavor: [
    { en: ['The Big Top', 'A striped tent, sawdust on the floor, and a rope stretched high between two platforms. The key waits on the far one.'],
      fr: ['Le Grand Chapiteau', 'Une tente rayée, de la sciure au sol et une corde tendue haut entre deux plateformes. La clé attend sur la plus lointaine.'] },
    { en: ['The Windy Attic', 'A rope crosses the attic between the rafters. The skylight is open, and the wind is in a playful mood.'],
      fr: ['Le Grenier venteux', 'Une corde traverse le grenier entre les poutres. La lucarne est ouverte, et le vent a envie de jouer.'] },
    { en: ['The Toy Circus', 'A wind-up acrobat on a string, a little fan, and a sign: "Walk the rope, win the key".'],
      fr: ['Le Cirque miniature', 'Un acrobate mécanique sur un fil, un petit ventilateur et un panneau : « Traverse le fil, gagne la clé ».'] },
  ],
  generate,
  answer,
  answerText: (d) => d.gusts.map((g) => `step ${g.at}: lean ${g.from === 'L' ? 'left' : 'right'}${g.big ? ' + crouch' : ''}`).join('; '),
  check,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    const L = tr(T);
    const st = { pos: 0, walking: false, lean: null, crouch: false, falling: false, done: false };
    let leanUntil = 0;
    let crouchUntil = 0;
    let cp = 0;
    let timer = null;
    const { svg, place } = scene(d, { socks: true });
    const label = h('p', { class: 'tr-step' });
    const status = h('p', { class: 'tr-status' }, L.ready);
    const send = () => sendTo(ctx, { st, cp });
    const refresh = () => {
      const now = performance.now();
      st.lean = now < leanUntil ? st.leanSide : null;
      st.crouch = now < crouchUntil;
      place(st);
      label.textContent = L.step(st.pos, d.steps);
      go.disabled = st.walking || st.done || st.falling;
      go.textContent = st.walking ? L.stop : L.go;
    };
    const stopWalking = () => { st.walking = false; clearInterval(timer); timer = null; };
    const stepOnce = () => {
      refresh();
      const next = st.pos + 1;
      const why = judge(d, next, st.lean, st.crouch);
      st.pos = next;
      if (why) {
        stopWalking();
        st.falling = true;
        audio.fail();
        shake(svg);
        ctx.mistake();
        status.textContent = `${L.fell} ${L.why[why]}`;
        refresh();
        send();
        setTimeout(() => { st.falling = false; st.pos = cp; refresh(); send(); }, 1500);
        return;
      }
      if (d.gusts.some((g) => g.at === next)) audio.chime(st.crouch ? 523 : 659);
      else audio.click();
      if (next === d.mid) cp = d.mid;
      if (next === d.steps) {
        stopWalking();
        st.done = true;
        audio.success();
        status.textContent = L.win;
        setTimeout(() => ctx.solve(), 1400);
      } else if (next === d.mid) {
        stopWalking(); // a breather on the middle platform
        status.textContent = L.ready;
      }
      refresh();
      send();
    };
    const go = h('button', { class: 'btn primary', onclick: () => {
      audio.unlock();
      if (st.walking || st.done || st.falling) return;
      st.walking = true;
      status.textContent = ' ';
      timer = setInterval(stepOnce, d.every * 1000);
      refresh();
      send();
    } }, L.go);
    const crouch = h('button', { class: 'btn tr-crouch', onclick: () => {
      audio.unlock();
      crouchUntil = performance.now() + CROUCH_MS;
      refresh();
      send();
      setTimeout(() => { refresh(); send(); }, CROUCH_MS + 20);
    } }, L.crouch);
    listen(ctx, (m) => {
      if (m.sync) send();
      if (m.lean === 'L' || m.lean === 'R') {
        st.leanSide = m.lean;
        leanUntil = performance.now() + LEAN_MS;
        refresh();
        send();
        setTimeout(() => { refresh(); send(); }, LEAN_MS + 20);
      }
    });
    ctx.onCleanup(stopWalking);
    const offline = needsLink(ctx, send);
    refresh();
    return h('div', { class: 'puzzle tightrope' }, offline, label, svg, status,
      h('div', { class: 'row' }, go, crouch),
      note(h('p', { class: 'small' }, L.solverNote)));
  },

  renderGuide(d, ctx) {
    const L = tr(T);
    const { svg, place } = scene(d, { clouds: true });
    const label = h('p', { class: 'tr-step' });
    const status = h('p', { class: 'tr-status' }, ' ');
    let last = { pos: 0 };
    listen(ctx, (m) => {
      if (!m.st) return;
      const st = m.st;
      if (st.falling && !last.falling) { audio.fail(); status.textContent = L.fell; }
      else if (st.done && !last.done) status.textContent = L.win;
      else if (st.walking) status.textContent = ' ';
      last = st;
      place(st);
      label.textContent = L.step(st.pos, d.steps);
    });
    const lean = (side) => h('button', { class: 'btn tr-lean', onclick: () => {
      audio.unlock();
      audio.click();
      sendTo(ctx, { lean: side });
    } }, L.lean[side]);
    setTimeout(() => sendTo(ctx, { sync: 1 }), 0);
    const offline = needsLink(ctx, () => sendTo(ctx, { sync: 1 }));
    place({ pos: 0 });
    label.textContent = L.step(0, d.steps);
    return h('div', { class: 'puzzle tightrope' }, offline, label, svg, status,
      h('div', { class: 'row tr-leans' }, lean('L'), lean('R')),
      note(h('p', { class: 'small' }, L.guideNote)));
  },
};
