// The catapult (real time): a toy catapult behind a high garden wall. The
// solver aims and fires but can't see over the wall; the guide watches the
// field from the tower and sees where every pebble lands. Land one in each
// haystack, and spare the chicken coop.
import { h, s, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { needsLink, sendTo, listen } from './live.js';

const BASE = -30; // the catapult, behind the wall (y = -8)
const HAY = 7; // haystack radius
const COOP = 6;
const COW = 6;
export const ANGLE = 30;
export const POWER = [20, 150];

const T = {
  en: {
    solver: (n) => `A catapult stands behind a high wall: you can't see where your pebbles land. Your partner watches the field from the tower. Land a pebble in ${n === 1 ? 'the haystack' : 'each of the two haystacks'}. Hitting the chicken coop costs a mistake.`,
    guide: (n) => `From the tower you see the whole field behind the wall, and every pebble your partner fires. Help them land one in ${n === 1 ? 'the haystack' : 'each of the two haystacks'}, and keep them away from the chicken coop. The dashed line shows where they're aiming (but not how hard).`,
    angle: 'Aim',
    power: 'Power',
    fire: 'Fire! 🪨',
    left: (n) => `${n}° left`, right: (n) => `${n}° right`, ahead: 'straight ahead',
    flying: 'Whoosh…',
    thud: 'Thud. It landed somewhere in the grass.',
    far: 'It flew a very long way… out of the field?',
    hay: 'Fwump! Right in a haystack!',
    again: 'Fwump! The same haystack again.',
    coop: 'Squawk! Feathers everywhere: that was the chicken coop!',
    cow: 'Moooo! A very surprised cow.',
    done: 'Every haystack hit!',
    wind: (dir) => `Wind: ${dir}`,
    dirs: { N: 'pushes away from the wall', S: 'pushes back toward the wall', E: 'pushes right', W: 'pushes left' },
    shots: 'Last pebbles: 1 is the newest.',
    solverNote: 'Small steps help your partner: change one thing at a time.',
    guideNote: 'The numbers mark the last pebbles (1 is the newest). "Further", "shorter", "more to the left"…',
  },
  fr: {
    solver: (n) => `Une catapulte se dresse derrière un haut mur : tu ne vois pas où tombent tes cailloux. Ton partenaire surveille le champ depuis la tour. Fais tomber un caillou dans ${n === 1 ? 'la meule de foin' : 'chacune des deux meules de foin'}. Toucher le poulailler coûte une vie.`,
    guide: (n) => `Depuis la tour, tu vois tout le champ derrière le mur, et chaque caillou que ton partenaire lance. Aide-le à en faire tomber un dans ${n === 1 ? 'la meule de foin' : 'chacune des deux meules de foin'}, et éloigne-le du poulailler. Les pointillés montrent où il vise (mais pas à quelle force).`,
    angle: 'Visée',
    power: 'Force',
    fire: 'Feu ! 🪨',
    left: (n) => `${n}° à gauche`, right: (n) => `${n}° à droite`, ahead: 'tout droit',
    flying: 'Fiouuu…',
    thud: 'Poc. Il est tombé quelque part dans l\'herbe.',
    far: 'Il est parti très loin… hors du champ ?',
    hay: 'Floump ! En plein dans une meule de foin !',
    again: 'Floump ! Encore la même meule.',
    coop: 'Cot cot ! Des plumes partout : c\'était le poulailler !',
    cow: 'Meuuuh ! Une vache très surprise.',
    done: 'Toutes les meules sont touchées !',
    wind: (dir) => `Vent : ${dir}`,
    dirs: { N: 'pousse loin du mur', S: 'pousse vers le mur', E: 'pousse à droite', W: 'pousse à gauche' },
    shots: 'Derniers cailloux : 1 est le plus récent.',
    solverNote: 'Des petits pas aident ton partenaire : ne change qu\'une chose à la fois.',
    guideNote: 'Les numéros marquent les derniers cailloux (1 est le plus récent). « Plus loin », « moins loin », « plus à gauche »…',
  },
};

const LEVELS = [
  { hay: 1, cows: 1, wind: false },
  { hay: 1, cows: 2, wind: true },
  { hay: 2, cows: 2, wind: true },
];
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

function generate(rng, level) {
  const cfg = LEVELS[level];
  for (;;) {
    const things = [];
    const free = (p, r) => things.every((q) => d2(p, q) >= r * r);
    // Haystacks: well within the catapult's swing, so wind can't put them out of reach.
    const hay = [];
    for (let t = 0; t < 200 && hay.length < cfg.hay; t++) {
      const p = [rng.int(-38, 38), rng.int(35, 92)];
      if (Math.abs(p[0]) * 20 > (p[1] - BASE) * 9 || !free(p, 30)) continue;
      hay.push(p);
      things.push(p);
    }
    if (hay.length < cfg.hay) continue;
    // The coop sits near a haystack, to make things interesting.
    const near = rng.pick(hay);
    const coop = [near[0] + rng.int(-18, 18), near[1] + rng.int(-18, 18)];
    if (d2(near, coop) > 20 * 20 || !hay.every((p) => d2(p, coop) >= 15 * 15)) continue;
    if (Math.abs(coop[0]) > 45 || coop[1] < 15 || coop[1] > 100) continue;
    things.push(coop);
    const cows = [];
    for (let t = 0; t < 200 && cows.length < cfg.cows; t++) {
      const p = [rng.int(-44, 44), rng.int(10, 98)];
      if (!free(p, 16)) continue;
      cows.push(p);
      things.push(p);
    }
    if (cows.length < cfg.cows) continue;
    let wind = [0, 0];
    if (cfg.wind) {
      wind = [rng.pick([-1, 1]) * rng.int(5, 10), rng.int(-5, 5)];
    }
    const flowers = [];
    for (let k = 0; k < 14; k++) flowers.push([rng.int(-48, 48), rng.int(0, 100), rng.int(0, 2)]);
    return { hay, coop, cows, wind, flowers };
  }
}

/** Where a pebble lands, for an aim (degrees, + is right) and a power. */
export function land(d, a, p) {
  const r = (a * Math.PI) / 180;
  return [p * Math.sin(r) + (d.wind[0] * p) / 100, BASE + p * Math.cos(r) + (d.wind[1] * p) / 100];
}

/** What a pebble at q hits. */
export function hit(d, q) {
  const hay = d.hay.findIndex((p) => d2(p, q) <= HAY * HAY);
  if (hay >= 0) return { kind: 'hay', i: hay };
  if (d2(d.coop, q) <= COOP * COOP) return { kind: 'coop' };
  if (d.cows.some((p) => d2(p, q) <= COW * COW)) return { kind: 'cow' };
  if (Math.abs(q[0]) > 55 || q[1] > 108) return { kind: 'far' };
  return { kind: 'grass' };
}

function aimFor(d, target) {
  let best = null;
  for (let a = -ANGLE; a <= ANGLE; a++) {
    for (let p = POWER[0]; p <= POWER[1]; p++) {
      const e = d2(land(d, a, p), target);
      if (!best || e < best.e) best = { a, p, e };
    }
  }
  return [best.a, best.p];
}

const answer = (d) => d.hay.map((p) => aimFor(d, p));
const check = (d, v) => Array.isArray(v) && d.hay.every((_, i) => v.some(([a, p]) => {
  const r = hit(d, land(d, a, p));
  return r.kind === 'hay' && r.i === i;
}));

const WIND_ARROW = { N: '↑', S: '↓', E: '→', W: '←' };
const windDirs = (w) => [w[0] > 0 ? 'E' : w[0] < 0 ? 'W' : null, w[1] >= 3 ? 'N' : w[1] <= -3 ? 'S' : null].filter(Boolean);

export default {
  id: 'catapult',
  name: 'The catapult',
  realtime: true,
  flavor: [
    { en: ['The Walled Garden', 'A high brick wall, a wooden catapult, and a bucket of pebbles. From the other side: a faint "moo".'],
      fr: ['Le Jardin clos', 'Un haut mur de briques, une catapulte en bois et un seau de cailloux. De l\'autre côté : un vague « meuh ».'] },
    { en: ['The Siege Room', 'Toy soldiers, a cardboard castle, and a catapult that actually works. The farm is just over the wall.'],
      fr: ['La Salle du siège', 'Des soldats de plomb, un château en carton et une catapulte qui marche pour de vrai. La ferme est juste derrière le mur.'] },
    { en: ['The Harvest Fair', 'A fairground game: "Land a pebble in the hay, win the key!" A sign adds: "Please spare the hens."'],
      fr: ['La Fête des moissons', 'Un jeu de kermesse : « Un caillou dans le foin, la clé est à toi ! » Un panneau ajoute : « Épargnez les poules, svp. »'] },
  ],
  generate,
  answer,
  answerText: (d) => answer(d).map(([a, p]) => `aim ${a}°, power ${p}`).join(' then '),
  check,
  solverHint: (d) => tr(T).solver(d.hay.length),
  guideHint: (d) => tr(T).guide(d.hay.length),

  renderSolver(d, ctx) {
    const L = tr(T);
    let a = 0;
    let p = 60;
    let shots = []; // newest first: {q, kind}
    let got = []; // haystacks hit
    let done = false;
    let flying = false;
    const state = () => ({ aim: a, shots: shots.slice(0, 6), got, done });
    const send = () => sendTo(ctx, state());
    const angleOut = h('output', { class: 'cp-val' });
    const powerOut = h('output', { class: 'cp-val' });
    const status = h('p', { class: 'cp-status' }, ' ');
    const arm = s('g', { class: 'cp-arm' }, s('line', { x1: 0, y1: 0, x2: 0, y2: -26 }), s('circle', { cx: 0, cy: -27, r: 3.5 }));
    const view = s('svg', { viewBox: '-50 -60 100 70', class: 'cp-view' },
      s('rect', { x: -50, y: -60, width: 100, height: 40, class: 'cp-sky' }),
      s('rect', { x: -50, y: -24, width: 100, height: 34, class: 'cp-ground' }),
      s('g', { class: 'cp-wall' }, Array.from({ length: 10 }, (_, i) => s('rect', { x: -50 + i * 10, y: -40, width: 10, height: 16 }))),
      s('g', { transform: 'translate(0 2)' }, s('rect', { x: -9, y: -2, width: 18, height: 5, rx: 1, class: 'cp-base' }), arm));
    const draw = () => {
      angleOut.textContent = a < 0 ? L.left(-a) : a > 0 ? L.right(a) : L.ahead;
      powerOut.textContent = String(p);
      arm.setAttribute('transform', `rotate(${a})`);
    };
    const stepper = (get, set, lo, hi) => [-5, -1, 1, 5].map((k) => h('button', { class: 'btn cp-step', onclick: () => {
      set(Math.max(lo, Math.min(hi, get() + k)));
      audio.click();
      draw();
      send();
    } }, k > 0 ? `+${k}` : `−${-k}`));
    const fire = h('button', { class: 'btn primary', onclick: () => {
      audio.unlock();
      if (flying || done) return;
      flying = true;
      fire.disabled = true;
      status.textContent = L.flying;
      view.classList.remove('throw');
      void view.getBoundingClientRect();
      view.classList.add('throw');
      setTimeout(() => {
        flying = false;
        fire.disabled = false;
        view.classList.remove('throw');
        const q = land(d, a, p);
        const r = hit(d, q);
        shots = [{ q: q.map((v) => Math.round(v * 10) / 10), kind: r.kind }, ...shots];
        if (r.kind === 'hay') {
          const fresh = !got.includes(r.i);
          if (fresh) got = [...got, r.i];
          audio.chime(fresh ? 880 : 660);
          status.textContent = fresh ? L.hay : L.again;
          if (got.length === d.hay.length) {
            done = true;
            audio.success();
            status.textContent = L.done;
            setTimeout(() => ctx.solve(), 1400);
          }
        } else if (r.kind === 'coop') {
          audio.fail();
          shake(view);
          ctx.mistake();
          status.textContent = L.coop;
          cooldown(fire, 3);
        } else {
          audio.click();
          status.textContent = L[r.kind === 'cow' ? 'cow' : r.kind === 'far' ? 'far' : 'thud'];
        }
        send();
      }, 1300);
    } }, L.fire);
    listen(ctx, (m) => { if (m.sync) send(); });
    const offline = needsLink(ctx, send);
    draw();
    return h('div', { class: 'puzzle catapult' }, offline, view, status,
      h('div', { class: 'cp-ctrl' },
        h('span', { class: 'cp-label' }, L.angle), angleOut, h('div', { class: 'cp-steps' }, stepper(() => a, (v) => { a = v; }, -ANGLE, ANGLE)),
        h('span', { class: 'cp-label' }, L.power), powerOut, h('div', { class: 'cp-steps' }, stepper(() => p, (v) => { p = v; }, POWER[0], POWER[1]))),
      fire, note(h('p', { class: 'small' }, L.solverNote)));
  },

  renderGuide(d, ctx) {
    const L = tr(T);
    const Y = (y) => -y; // north is up
    const marks = s('g', {});
    const aimLine = s('line', { x1: 0, y1: Y(BASE), x2: 0, y2: Y(BASE) - 150, class: 'cp-aim' });
    const hayEls = d.hay.map((p) => s('g', { class: 'cp-hay' },
      s('circle', { cx: p[0], cy: Y(p[1]), r: HAY, class: 'cp-hay-ring' }),
      s('text', { x: p[0], y: Y(p[1]) + 3, 'text-anchor': 'middle' }, '🌾')));
    const emoji = (p, e, cls = '') => s('text', { x: p[0], y: Y(p[1]) + 3, 'text-anchor': 'middle', class: `cp-thing ${cls}` }, e);
    const dirs = windDirs(d.wind);
    const map = s('svg', { viewBox: '-55 -108 110 146', class: 'cp-field' },
      s('defs', {}, s('clipPath', { id: 'cp-clip' }, s('rect', { x: -55, y: -108, width: 110, height: 146 }))),
      s('rect', { x: -55, y: -108, width: 110, height: 114, class: 'cp-grass' }),
      s('rect', { x: -55, y: 10, width: 110, height: 28, class: 'cp-yard' }),
      d.flowers.map(([x, y, k]) => s('text', { x, y: Y(y), class: 'cp-flower', 'text-anchor': 'middle' }, ['🌼', '🌱', '🍀'][k])),
      s('rect', { x: -55, y: 6, width: 110, height: 4, class: 'cp-wallline' }),
      s('g', { 'clip-path': 'url(#cp-clip)' }, aimLine),
      hayEls,
      emoji(d.coop, '🐔'),
      s('circle', { cx: d.coop[0], cy: Y(d.coop[1]), r: COOP, class: 'cp-coop-ring' }),
      d.cows.map((p) => emoji(p, '🐄', 'cow')),
      s('text', { x: 0, y: Y(BASE) + 3, 'text-anchor': 'middle', class: 'cp-thing' }, '🏰'),
      dirs.length ? s('text', { x: 50, y: -100, 'text-anchor': 'end', class: 'cp-windtxt' }, `💨 ${dirs.map((k) => WIND_ARROW[k]).join('')}`) : null,
      marks);
    const status = h('p', { class: 'cp-status' }, ' ');
    const show = (m) => {
      aimLine.setAttribute('transform', `rotate(${m.aim} 0 ${Y(BASE)})`);
      marks.replaceChildren(...m.shots.map((sh, i) => {
        const x = Math.max(-52, Math.min(52, sh.q[0]));
        const y = Y(Math.max(-5, Math.min(105, sh.q[1])));
        return s('g', { class: `cp-mark ${sh.kind}${i === 0 ? ' new' : ''}` },
          s('circle', { cx: x, cy: y, r: 3 }),
          s('text', { x, y: y + 1.6, 'text-anchor': 'middle' }, String(i + 1)));
      }));
      hayEls.forEach((el, i) => el.classList.toggle('got', m.got.includes(i)));
      status.textContent = m.done ? L.done : m.shots.length ? L.shots : ' ';
    };
    let seen = 0;
    listen(ctx, (m) => {
      if (!m.shots) return;
      if (m.shots.length && seen !== JSON.stringify(m.shots[0])) {
        if (seen) {
          const k = m.shots[0].kind;
          if (k === 'hay') audio.chime(880); else if (k === 'coop') audio.fail(); else audio.click();
        }
        seen = JSON.stringify(m.shots[0]);
      }
      show(m);
    });
    setTimeout(() => sendTo(ctx, { sync: 1 }), 0);
    const offline = needsLink(ctx, () => sendTo(ctx, { sync: 1 }));
    return h('div', { class: 'puzzle catapult' }, offline, map, status,
      dirs.length ? h('p', { class: 'small center' }, L.wind(dirs.map((k) => L.dirs[k]).join(', '))) : null,
      note(h('p', { class: 'small' }, L.guideNote)));
  },
};
