// Sinking stones (real time, connected phones only; takes the stepping
// stones' place): the solver sees the stones' colours and numbers; the guide
// has the ferryman's rules and watches the lantern live on a plain map. Every
// stone starts sinking a few seconds after you land on it, so the next hop
// has to be called quickly. The solver's phone runs the pond.
import { h, s } from '../ui.js';
import { note } from '../widgets.js';
import { PALETTE } from '../art.js';
import * as audio from '../audio.js';
import { tr, colorName } from '../i18n.js';
import * as stones from './stones.js';
import { isSafe } from './stones.js';
import { needsLink, sendTo, listen } from './live.js';

const T = {
  en: {
    atom: {
      color: (a) => `is ${colorName(a.v)}`,
      even: () => 'shows an even number',
      odd: () => 'shows an odd number',
      gt: (a) => `shows a number bigger than ${a.v}`,
      lt: (a) => `shows a number smaller than ${a.v}`,
    },
    base: (x) => `A stone is safe if it ${x}.`,
    excl: (x) => `But never step on a stone that ${x}.`,
    frog: 'A stone with a frog on it is always safe. Frogs know best.',
    solver: (sec) => `Cross the pond to the far bank (top), hopping up, down, left or right. Your partner knows which stones are safe and sees where you are. Don't dawdle: a stone starts to sink ${sec} seconds after you land on it.`,
    guide: (sec) => `You know which stones are safe and you see your partner's lantern, but not the stones' colours and numbers: ask! A stone sinks ${sec} seconds after your partner lands on it, so be quick.`,
    rules: 'The ferryman\'s advice',
    map: 'The pond, seen from the bridge',
    mapNote: 'From up here the stones all look grey. The ring around the lantern is the time left on that stone.',
    splash: 'Splash! That stone wasn\'t safe. Back to the bank.',
    sank: 'Glub… the stone sank under you. Back to the bank.',
    far: 'Too far to jump: hop to a stone right next to you.',
    start: 'Start from a stone in the bottom row.',
    bank: 'Near bank',
    farBank: 'Far bank',
    across: 'Across!',
  },
  fr: {
    atom: {
      color: (a) => `est ${colorName(a.v, 'f')}`,
      even: () => 'porte un nombre pair',
      odd: () => 'porte un nombre impair',
      gt: (a) => `porte un nombre plus grand que ${a.v}`,
      lt: (a) => `porte un nombre plus petit que ${a.v}`,
    },
    base: (x) => `Une pierre est sûre si elle ${x}.`,
    excl: (x) => `Mais ne marche jamais sur une pierre qui ${x}.`,
    frog: 'Une pierre avec une grenouille dessus est toujours sûre. Les grenouilles savent.',
    solver: (sec) => `Traverse l'étang jusqu'à la rive d'en face (en haut), en sautant en haut, en bas, à gauche ou à droite. Ton partenaire sait quelles pierres sont sûres et voit où tu es. Ne traîne pas : une pierre commence à couler ${sec} secondes après que tu as sauté dessus.`,
    guide: (sec) => `Tu sais quelles pierres sont sûres et tu vois la lanterne de ton partenaire, mais pas la couleur ni le nombre des pierres : demande-les ! Une pierre coule ${sec} secondes après que ton partenaire a sauté dessus, alors sois rapide.`,
    rules: 'Les conseils du passeur',
    map: 'L\'étang, vu du pont',
    mapNote: 'D\'ici, toutes les pierres ont l\'air grises. L\'anneau autour de la lanterne, c\'est le temps qui reste sur cette pierre.',
    splash: 'Plouf ! Cette pierre n\'était pas sûre. Retour sur la rive.',
    sank: 'Glouglou… la pierre a coulé sous toi. Retour sur la rive.',
    far: 'Trop loin pour sauter : vise une pierre juste à côté.',
    start: 'Commence par une pierre de la rangée du bas.',
    bank: 'Rive proche',
    farBank: 'Rive d\'en face',
    across: 'Traversé !',
  },
};

const C = 20;
const RING = 2 * Math.PI * 9.6;

function generate(rng, level) {
  return { ...stones.generate(rng, level), sinkMs: [8000, 6500, 5500][level] };
}

/** The pond; `faces`: show colours and numbers (the solver's view). */
function pond(d, L, faces, onTap) {
  const svg = s('svg', { viewBox: `0 -14 ${d.cols * C} ${d.rows * C + 28}`, class: 'pond' },
    s('rect', { x: 0, y: -14, width: d.cols * C, height: 14, class: 'bank' }),
    s('text', { x: d.cols * C / 2, y: -4, class: 'bank-label', 'text-anchor': 'middle' }, L.farBank),
    s('rect', { x: 0, y: 0, width: d.cols * C, height: d.rows * C, class: 'water' }),
    s('rect', { x: 0, y: d.rows * C, width: d.cols * C, height: 14, class: 'bank' }),
    s('text', { x: d.cols * C / 2, y: d.rows * C + 10, class: 'bank-label', 'text-anchor': 'middle' }, L.bank));
  const cells = d.stones.map((st, i) => {
    const x = i % d.cols;
    const y = Math.floor(i / d.cols);
    const g = s('g', { class: `stone${faces ? '' : ' plain'}`, transform: `translate(${x * C + C / 2} ${y * C + C / 2})` },
      s('ellipse', { rx: 8.6, ry: 7.8, fill: faces ? PALETTE[st.color] : '#8d8a96', class: 'stone-body' }),
      faces && s('text', { y: 3.2, class: 'stone-num', 'text-anchor': 'middle' }, String(st.num)),
      faces && st.frog && s('text', { x: 6, y: -3, class: 'stone-frog', 'text-anchor': 'middle' }, '🐸'));
    if (onTap) g.addEventListener('click', () => onTap(x, y, g));
    svg.append(g);
    return g;
  });
  const ring = s('circle', { r: 9.6, class: 'sink-ring', 'stroke-dasharray': RING, 'stroke-dashoffset': 0 });
  const lantern = s('text', { class: 'hopper', 'text-anchor': 'middle' }, '🏮');
  svg.append(ring, lantern);
  // Puts the lantern on a stone (or on the bank) and starts the stone's countdown.
  const show = (cur, msLeft, sinkMs) => {
    cells.forEach((c) => c.classList.remove('wobble'));
    if (!cur) {
      lantern.setAttribute('x', d.cols * C / 2);
      lantern.setAttribute('y', d.rows * C + 26);
      lantern.style.opacity = '0';
      ring.style.opacity = '0';
      return;
    }
    const [x, y] = cur;
    lantern.setAttribute('x', x * C + C / 2);
    lantern.setAttribute('y', y * C + C / 2 + 2);
    lantern.style.opacity = '1';
    if (y === 0 || msLeft == null) {
      ring.style.opacity = '0';
      return;
    }
    ring.setAttribute('cx', x * C + C / 2);
    ring.setAttribute('cy', y * C + C / 2);
    ring.style.opacity = '1';
    ring.style.transition = 'none';
    ring.style.strokeDashoffset = String(RING * (1 - msLeft / sinkMs));
    void ring.getBoundingClientRect();
    ring.style.transition = `stroke-dashoffset ${msLeft}ms linear`;
    ring.style.strokeDashoffset = String(RING);
    const cell = cells[y * d.cols + x];
    const wobbleIn = Math.max(0, msLeft - 1800);
    clearTimeout(show.t);
    show.t = setTimeout(() => cell.classList.add('wobble'), wobbleIn);
  };
  return { svg, cells, show };
}

export default {
  id: 'sink',
  name: 'Sinking stones',
  realtime: true,
  flavor: [
    { en: ['The Lily Pond', 'The stepping stones bob gently… a little too gently. Don\'t stand still.'],
      fr: ['La Mare aux nénuphars', 'Les pierres de gué tanguent doucement… un peu trop. Ne reste pas planté là.'] },
    { en: ['The Flooded Cellar', 'Bricks stick out of the black water, and they sink a little more with every step.'],
      fr: ['La Cave inondée', 'Des briques dépassent de l\'eau noire, et s\'enfoncent un peu plus à chaque pas.'] },
    { en: ['The Marsh', 'Tussocks of moss dot the marsh. They hold you for a moment, then give way.'],
      fr: ['Le Marais', 'Des touffes de mousse parsèment le marais. Elles te portent un instant, puis cèdent.'] },
  ],
  generate,
  answer: stones.answer,
  check: stones.check,
  answerText: (d) => `Hop: ${d.path.map(([x, y]) => `(${x + 1},${y + 1})`).join(' → ')} (column, row from the top)`,
  solverHint: (d) => tr(T).solver(Math.round(d.sinkMs / 1000)),
  guideHint: (d) => tr(T).guide(Math.round(d.sinkMs / 1000)),

  renderSolver(d, ctx) {
    const L = tr(T);
    let cur = null;
    let landed = 0;
    let done = false;
    let timer = null;
    const status = h('p', { class: 'sink-status' }, '');
    const msLeft = () => Math.max(0, d.sinkMs - (Date.now() - landed));
    const broadcast = (ev = null) => sendTo(ctx, { cur, left: cur ? msLeft() : null, ev });
    const back = (msg, ev) => {
      clearTimeout(timer);
      cur = null;
      view.cells.forEach((c) => c.classList.remove('visited'));
      status.textContent = msg;
      view.show(null);
      broadcast(ev);
    };
    const view = pond(d, L, true, (x, y, g) => {
      if (done) return;
      audio.unlock();
      if (!cur && y !== d.rows - 1) {
        ctx.toast(L.start);
        return;
      }
      if (cur && Math.abs(cur[0] - x) + Math.abs(cur[1] - y) !== 1) {
        ctx.toast(L.far);
        return;
      }
      if (!isSafe(d.rule, d.stones[y * d.cols + x])) {
        audio.fail();
        ctx.mistake();
        g.classList.remove('sink');
        void g.getBoundingClientRect();
        g.classList.add('sink');
        back(L.splash, 'splash');
        return;
      }
      audio.click();
      cur = [x, y];
      landed = Date.now();
      status.textContent = '';
      g.classList.add('visited');
      clearTimeout(timer);
      if (y === 0) {
        done = true;
        view.show(cur, null, d.sinkMs);
        status.textContent = L.across;
        broadcast('win');
        setTimeout(() => ctx.solve(), 500);
        return;
      }
      view.show(cur, d.sinkMs, d.sinkMs);
      broadcast();
      timer = setTimeout(() => {
        if (done) return;
        audio.fail();
        const cell = view.cells[cur[1] * d.cols + cur[0]];
        cell.classList.remove('sink');
        void cell.getBoundingClientRect();
        cell.classList.add('sink');
        back(L.sank, 'sank');
      }, d.sinkMs);
    });
    ctx.onCleanup(() => clearTimeout(timer));
    view.show(null);
    listen(ctx, (m) => { if (m.sync) broadcast(); });
    const offline = needsLink(ctx, () => broadcast());
    setTimeout(() => broadcast(), 0);
    return h('div', { class: 'puzzle stones sink' }, offline, view.svg, status);
  },

  renderGuide(d, ctx) {
    const L = tr(T);
    const r = d.rule;
    const view = pond(d, L, false, null);
    view.show(null);
    const status = h('p', { class: 'small sink-status' }, '');
    const trail = new Set();
    listen(ctx, (m) => {
      if (!('cur' in m)) return;
      if (!m.cur) trail.clear();
      else trail.add(m.cur[1] * d.cols + m.cur[0]);
      view.cells.forEach((c, i) => c.classList.toggle('visited', trail.has(i)));
      view.show(m.cur, m.left, d.sinkMs);
      if (m.ev === 'splash') {
        status.textContent = L.splash;
        audio.fail();
      } else if (m.ev === 'sank') {
        status.textContent = L.sank;
        audio.fail();
      } else if (m.ev === 'win') status.textContent = L.across;
      else status.textContent = '';
    });
    const offline = needsLink(ctx, () => sendTo(ctx, { sync: 1 }));
    setTimeout(() => sendTo(ctx, { sync: 1 }), 0);
    return h('div', { class: 'sink-guide' }, offline,
      note(h('h3', {}, L.rules),
        h('ul', { class: 'clues' },
          h('li', {}, L.base(L.atom[r.base.k](r.base))),
          r.excl && h('li', {}, L.excl(L.atom[r.excl.k](r.excl))),
          r.frog && h('li', {}, L.frog))),
      h('h3', {}, L.map), view.svg, status, h('p', { class: 'small' }, L.mapNote));
  },
};
