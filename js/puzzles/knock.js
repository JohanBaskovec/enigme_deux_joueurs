// The secret knock (real time): the door only opens to the right rhythm.
// The guide has the rhythm (drawn, and they can listen to it); the solver
// knocks on the door. The guide sees each try drawn under the rhythm, so
// they can coach: "slower at the end!"
import { h, s, shake } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { needsLink, sendTo, listen } from './live.js';

const T = {
  en: {
    solver: (n) => `This door opens to a secret knock of ${n} knocks. Your partner knows the rhythm: get them to sing it or tap it on the table, then knock on the door. Any speed will do, as long as the rhythm is right.`,
    guide: (n) => `You know the secret knock (${n} knocks). Listen to it, then sing it, clap it or tap it on the table for your partner. Each time they knock, their try is drawn under the rhythm.`,
    knock: 'Knock on the door',
    listen: 'Listen to the knock',
    wait: 'The door waits…',
    shut: 'The door stays shut. Not quite the right rhythm.',
    open: 'Click! The door unlocks.',
    rhythm: 'The secret knock',
    tries: 'Their last try:',
    knocking: 'Your partner is knocking…',
    none: 'No try yet.',
    good: 'The right rhythm!',
    solverNote: 'Knock with the whole rhythm in one go. If you stop for more than two seconds, the door forgets and you start again.',
    guideNote: 'Each dot is a knock; the space between them is the time to wait. Red marks show where the try was off.',
  },
  fr: {
    solver: (n) => `Cette porte s'ouvre sur un toc-toc secret de ${n} coups. Ton partenaire connaît le rythme : fais-le-lui chanter ou taper sur la table, puis frappe à la porte. Peu importe la vitesse, tant que le rythme est juste.`,
    guide: (n) => `Tu connais le toc-toc secret (${n} coups). Écoute-le, puis chante-le, frappe-le dans tes mains ou sur la table pour ton partenaire. Chaque fois qu'il frappe, son essai s'affiche sous le rythme.`,
    knock: 'Frapper à la porte',
    listen: 'Écouter le toc-toc',
    wait: 'La porte attend…',
    shut: 'La porte reste fermée. Ce n\'est pas tout à fait le bon rythme.',
    open: 'Clic ! La porte se déverrouille.',
    rhythm: 'Le toc-toc secret',
    tries: 'Son dernier essai :',
    knocking: 'Ton partenaire frappe…',
    none: 'Pas encore d\'essai.',
    good: 'Le bon rythme !',
    solverNote: 'Frappe tout le rythme d\'un coup. Si tu t\'arrêtes plus de deux secondes, la porte oublie et il faut recommencer.',
    guideNote: 'Chaque point est un coup ; l\'espace entre deux points, c\'est le temps d\'attente. Les marques rouges montrent où l\'essai était faux.',
  },
};

const LEVELS = [
  { knocks: 5, gaps: [1, 2], beat: 330 },
  { knocks: 7, gaps: [1, 2, 3], beat: 300 },
  { knocks: 8, gaps: [0.5, 1, 2], beat: 300 },
];
const TOL = 0.28; // each gap may be this much off (as a share of its length)
const FORGET = 2000; // ms of silence before the door forgets a try

function generate(rng, level) {
  const cfg = LEVELS[level];
  for (;;) {
    const gaps = [];
    while (gaps.length < cfg.knocks - 1) {
      const g = rng.pick(cfg.gaps);
      if (g === 0.5 && gaps[gaps.length - 1] === 0.5) continue; // no rolls of three quick knocks
      gaps.push(g);
    }
    // Every kind of gap appears, and the rhythm isn't the same backwards (more memorable).
    if (cfg.gaps.every((g) => gaps.includes(g)) && gaps.join() !== [...gaps].reverse().join()) return { gaps, beat: cfg.beat };
  }
}

/** The knock times (ms) at the written speed. */
const answer = (d) => { let t = 0; return [0, ...d.gaps.map((g) => (t += g * d.beat))]; };

/** Judge a try (knock times in ms): which gaps were off, or null when it is the right rhythm. */
export function judge(d, times) {
  if (times.length !== d.gaps.length + 1) return { ok: false, off: [] };
  const total = d.gaps.reduce((a, b) => a + b, 0);
  const unit = (times[times.length - 1] - times[0]) / total;
  if (unit < 120 || unit > 900) return { ok: false, off: d.gaps.map((_, i) => i) };
  const off = [];
  d.gaps.forEach((g, i) => {
    const got = (times[i + 1] - times[i]) / unit;
    if (Math.abs(got - g) > TOL * g) off.push(i);
  });
  return { ok: !off.length, off };
}
const check = (d, times) => Array.isArray(times) && judge(d, times).ok;

let ac = null;
function knockSound(when = 0) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = ac || new AC();
  if (ac.state === 'suspended') ac.resume();
  const t = ac.currentTime + when;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(190, t);
  o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.6, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + 0.2);
  // A little wooden click on top.
  const n = ac.createBufferSource();
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.03), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  const ng = ac.createGain();
  ng.gain.value = 0.25;
  n.buffer = buf;
  n.connect(ng).connect(ac.destination);
  n.start(t);
}

/** The rhythm as dots on a line; `times` (a try) is drawn under it, scaled to the same length. */
function timeline(d, attempt) {
  const total = d.gaps.reduce((a, b) => a + b, 0);
  const x = (u) => 6 + (u / total) * 88;
  let u = 0;
  const xs = [0, ...d.gaps.map((g) => (u += g))].map(x);
  const els = [s('line', { x1: 3, y1: 10, x2: 97, y2: 10, class: 'kn-line' }),
    ...xs.map((cx) => s('circle', { cx, cy: 10, r: 2, class: 'kn-dot' }))];
  if (attempt) {
    const { times, off } = attempt;
    const span = times[times.length - 1] - times[0] || 1;
    const ax = times.map((t) => 6 + ((t - times[0]) / span) * 88);
    els.push(s('line', { x1: 3, y1: 26, x2: 97, y2: 26, class: 'kn-line' }));
    for (let i = 0; i + 1 < ax.length; i++) {
      if (off.includes(i)) els.push(s('rect', { x: ax[i], y: 22, width: Math.max(1, ax[i + 1] - ax[i]), height: 8, rx: 2, class: 'kn-off' }));
    }
    ax.forEach((cx) => els.push(s('circle', { cx, cy: 26, r: 1.7, class: 'kn-try' })));
  }
  return s('svg', { viewBox: `0 0 100 ${attempt ? 34 : 20}`, class: 'kn-timeline' }, els);
}

export default {
  id: 'knock',
  name: 'The secret knock',
  realtime: true,
  flavor: [
    { en: ['The Speakeasy Door', 'A heavy door with a tiny shutter. Whoever is behind it only answers the right knock.'],
      fr: ['La Porte du cabaret', 'Une lourde porte avec un minuscule judas. Derrière, on ne répond qu\'au bon toc-toc.'] },
    { en: ['The Old Friend\'s Study', '"Knock like we used to," says the note pinned to the door.'],
      fr: ['Le Bureau du vieil ami', '« Frappe comme avant », dit le mot épinglé sur la porte.'] },
    { en: ['The Tree House', 'A rope ladder, a trapdoor, and a sign: "Members only. Use the secret knock."'],
      fr: ['La Cabane dans l\'arbre', 'Une échelle de corde, une trappe, et un panneau : « Réservé aux membres. Toc-toc secret obligatoire. »'] },
  ],
  generate,
  answer,
  answerText: (d) => `Gaps (in beats): ${d.gaps.join(' ')}`,
  check,
  solverHint: (d) => tr(T).solver(d.gaps.length + 1),
  guideHint: (d) => tr(T).guide(d.gaps.length + 1),

  renderSolver(d, ctx) {
    const L = tr(T);
    let times = [];
    let timer = null;
    let calm = 0;
    let done = false;
    const status = h('p', { class: 'kn-status' }, L.wait);
    const dots = h('div', { class: 'kn-count' });
    const paint = () => dots.replaceChildren(...times.map(() => h('span', {})));
    const finish = () => {
      clearTimeout(timer);
      const r = judge(d, times);
      sendTo(ctx, { attempt: { times, off: r.off, ok: r.ok } });
      if (r.ok) {
        done = true;
        audio.success();
        status.textContent = L.open;
        door.classList.add('open');
        setTimeout(() => ctx.solve(), 1200);
      } else {
        audio.fail();
        shake(door);
        status.textContent = L.shut;
        calm = Date.now() + 1200;
      }
      times = [];
      setTimeout(paint, 600);
    };
    const door = h('button', {
      class: 'kn-door',
      onpointerdown: (e) => {
        e.preventDefault();
        audio.unlock();
        if (done || Date.now() < calm) return;
        knockSound();
        door.classList.remove('knocked');
        void door.offsetWidth;
        door.classList.add('knocked');
        times.push(performance.now());
        sendTo(ctx, { tap: times.length });
        status.textContent = '';
        paint();
        clearTimeout(timer);
        if (times.length === d.gaps.length + 1) finish();
        else timer = setTimeout(() => { times = []; paint(); status.textContent = L.wait; sendTo(ctx, { tap: 0 }); }, FORGET);
      },
      oncontextmenu: (e) => e.preventDefault(),
    }, h('span', { class: 'kn-knocker' }, '🚪'), h('small', {}, L.knock));
    ctx.onCleanup(() => clearTimeout(timer));
    const offline = needsLink(ctx);
    return h('div', { class: 'puzzle knock' }, offline, door, dots, status, note(h('p', { class: 'small' }, L.solverNote)));
  },

  renderGuide(d, ctx) {
    const L = tr(T);
    const tries = h('div', { class: 'kn-tries' }, h('p', { class: 'small' }, L.none));
    const live = h('p', { class: 'kn-status' });
    const play = h('button', { class: 'btn', onclick: () => {
      audio.unlock();
      let t = 0.05;
      knockSound(t);
      for (const g of d.gaps) { t += (g * d.beat) / 1000; knockSound(t); }
    } }, `🔊 ${L.listen}`);
    listen(ctx, (m) => {
      if ('tap' in m) live.textContent = m.tap ? `${L.knocking} ${'●'.repeat(m.tap)}` : '';
      if (m.attempt) {
        live.textContent = m.attempt.ok ? L.good : '';
        tries.replaceChildren(h('p', { class: 'small' }, L.tries), timeline(d, m.attempt));
      }
    });
    const offline = needsLink(ctx);
    return h('div', { class: 'puzzle knock' }, offline,
      note(h('h3', {}, L.rhythm), timeline(d, null), play, tries),
      live, h('p', { class: 'small center' }, L.guideNote));
  },
};
