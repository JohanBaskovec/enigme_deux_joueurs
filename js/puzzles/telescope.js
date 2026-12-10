// The observatory: a comet is hiding among faint smudges in the night sky.
// The solver looks through the telescope (a small round patch of sky, moved
// by dragging); the guide has the star chart, with the star patterns named
// and the comet circled. Find it, centre it, take the photo. On hard rooms
// the telescope shows the sky upside down, as real ones do.
import { h, s, shake } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { dpad, STEP } from './live.js';

const W = 300;
const H = 200;
const R = 34; // radius of the telescope's view

// Star patterns: points (before turning), and whether they are joined in a loop.
const PATTERNS = {
  w: { pts: [[0, 0], [5, 11], [11, 4], [17, 11], [22, 0]], loop: false, name: { en: 'the W', fr: 'le W' } },
  kite: { pts: [[8, 0], [0, 8], [8, 24], [16, 8]], loop: true, name: { en: 'the Kite', fr: 'le Cerf-volant' } },
  triangle: { pts: [[0, 16], [9, 0], [18, 16]], loop: true, name: { en: 'the Triangle', fr: 'le Triangle' } },
  cross: { pts: [[8, 0], [8, 9], [8, 22], [0, 7], [16, 7]], loop: false, cross: true, name: { en: 'the Cross', fr: 'la Croix' } },
  row: { pts: [[0, 0], [7, 2], [14, 4], [21, 6]], loop: false, name: { en: 'the Row', fr: 'la Rangée' } },
  square: { pts: [[0, 0], [13, 0], [13, 13], [0, 13]], loop: true, name: { en: 'the Square', fr: 'le Carré' } },
  ladle: { pts: [[0, 0], [6, 2], [11, 5], [16, 6], [25, 6], [25, 14], [16, 14]], loop: false, ladle: true, name: { en: 'the Ladle', fr: 'la Louche' } },
  twins: { pts: [[0, 0], [4, 1]], loop: false, red: true, name: { en: 'the Red Twins', fr: 'les Jumelles rouges' } },
};

const T = {
  en: {
    solver: (flip) => `A comet is somewhere in tonight's sky, but so are some faint galaxies that look just like it. Look around with the telescope (drag the sky), describe the star patterns you see, and let your partner, who has the star chart, guide you to the comet. Centre it and take the photo. A photo of the wrong smudge costs a mistake.${flip ? ' This telescope shows the sky upside down!' : ''}`,
    guide: (flip) => `You have the star chart: the patterns are named and the comet is circled. Your partner only sees a small round patch of sky through the telescope. Work out where they are from what they describe, then guide them to the comet.${flip ? ' Careful: their telescope shows the sky upside down, so their up is your down and their left is your right.' : ''}`,
    photo: 'Take the photo 📷',
    none: 'Nothing in the crosshairs.',
    galaxy: 'Just a faint galaxy. Not the comet!',
    comet: 'The comet! What a photo.',
    chart: 'Star chart',
    comet1: 'comet',
    solverNote: 'Drag the sky to look around, or use the arrows. Put the comet right in the middle of the crosshairs.',
    guideNote: 'The faint smudges all look the same in the telescope: only the chart says which one is the comet.',
  },
  fr: {
    solver: (flip) => `Une comète se cache dans le ciel de ce soir, mais aussi quelques galaxies pâles qui lui ressemblent trait pour trait. Regarde autour avec le télescope (fais glisser le ciel), décris les motifs d'étoiles que tu vois, et laisse ton partenaire, qui a la carte du ciel, te guider jusqu'à la comète. Centre-la et prends la photo. Une photo de la mauvaise tache coûte une vie.${flip ? ' Ce télescope montre le ciel à l\'envers !' : ''}`,
    guide: (flip) => `Tu as la carte du ciel : les motifs sont nommés et la comète est entourée. Ton partenaire ne voit qu'un petit rond de ciel dans le télescope. Devine où il est d'après ce qu'il décrit, puis guide-le jusqu'à la comète.${flip ? ' Attention : son télescope montre le ciel à l\'envers, son haut est ton bas et sa gauche ta droite.' : ''}`,
    photo: 'Prendre la photo 📷',
    none: 'Rien dans le viseur.',
    galaxy: 'Juste une galaxie pâle. Pas la comète !',
    comet: 'La comète ! Quelle photo.',
    chart: 'Carte du ciel',
    comet1: 'comète',
    solverNote: 'Fais glisser le ciel pour regarder autour, ou utilise les flèches. Mets la comète pile au centre du viseur.',
    guideNote: 'Dans le télescope, les taches pâles se ressemblent toutes : seule la carte dit laquelle est la comète.',
  },
};

const LEVELS = [
  { patterns: 5, smudges: 3, flip: false },
  { patterns: 6, smudges: 4, flip: false },
  { patterns: 7, smudges: 5, flip: true },
];

const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

function generate(rng, level) {
  const cfg = LEVELS[level];
  for (;;) {
    const kinds = rng.sample(Object.keys(PATTERNS), cfg.patterns);
    const patterns = [];
    let tries = 0;
    for (const kind of kinds) {
      while (tries++ < 500) {
        const c = [rng.int(28, W - 28), rng.int(26, H - 26)];
        if (patterns.some((p) => d2(p.c, c) < 58 * 58)) continue;
        const turn = rng.int(0, 3);
        const P = PATTERNS[kind];
        const mx = Math.max(...P.pts.map((p) => p[0])) / 2;
        const my = Math.max(...P.pts.map((p) => p[1])) / 2;
        const stars = P.pts.map(([x, y]) => {
          let dx = x - mx;
          let dy = y - my;
          for (let k = 0; k < turn; k++) [dx, dy] = [-dy, dx];
          return [Math.round((c[0] + dx * 1.3) * 10) / 10, Math.round((c[1] + dy * 1.3) * 10) / 10];
        });
        patterns.push({ kind, c, stars });
        break;
      }
    }
    if (patterns.length < cfg.patterns) continue;
    const bright = patterns.flatMap((p) => p.stars);
    const smudges = [];
    while (smudges.length < cfg.smudges && tries++ < 2000) {
      const c = [rng.int(14, W - 14), rng.int(14, H - 14)];
      if (smudges.some((m) => d2(m, c) < 45 * 45) || bright.some((b) => d2(b, c) < 14 * 14)) continue;
      smudges.push(c);
    }
    if (smudges.length < cfg.smudges) continue;
    const faint = [];
    while (faint.length < 120) {
      const p = [rng.int(2, (W - 2) * 10) / 10, rng.int(2, (H - 2) * 10) / 10];
      if (bright.some((b) => d2(b, p) < 25) || smudges.some((m) => d2(m, p) < 36)) continue;
      faint.push([p[0], p[1], rng.int(4, 9) / 10]);
    }
    const comet = rng.int(0, smudges.length - 1);
    let start;
    do start = [rng.int(R, W - R), rng.int(R, H - R)];
    while (d2(start, smudges[comet]) < 90 * 90);
    return { patterns, smudges, comet, faint, start, flip: cfg.flip, tilt: smudges.map(() => rng.int(0, 5) * 30) };
  }
}

const answer = (d) => d.smudges[d.comet];
const check = (d, p) => Array.isArray(p) && d2(p, d.smudges[d.comet]) <= 25;

/** The sky's stars and smudges (both phones draw the same sky). */
function sky(d, chart) {
  const els = [s('defs', {}, s('radialGradient', { id: chart ? 'tl-fuzz-c' : 'tl-fuzz' },
    s('stop', { offset: '0%', 'stop-color': '#e8f0ff', 'stop-opacity': 0.85 }),
    s('stop', { offset: '100%', 'stop-color': '#e8f0ff', 'stop-opacity': 0 })))];
  els.push(...d.faint.map(([x, y, r]) => s('circle', { cx: x, cy: y, r, class: 'tl-faint' })));
  for (const p of d.patterns) {
    const P = PATTERNS[p.kind];
    if (chart && !P.red) {
      const pts = p.stars;
      let path = '';
      if (P.cross) path = `M${pts[0]} L${pts[2]} M${pts[3]} L${pts[4]}`;
      else path = `M${pts.map((q) => q.join(' ')).join(' L')}${P.loop ? ' Z' : ''}`;
      els.push(s('path', { d: path, class: 'tl-join' }));
    }
    els.push(...p.stars.map(([x, y]) => s('circle', { cx: x, cy: y, r: 1.5, class: `tl-bright${P.red ? ' red' : ''}` })));
  }
  els.push(...d.smudges.map(([x, y], i) => s('ellipse', {
    cx: x, cy: y, rx: 4.2, ry: 2.4, fill: `url(#${chart ? 'tl-fuzz-c' : 'tl-fuzz'})`, transform: `rotate(${d.tilt[i]} ${x} ${y})`,
  })));
  return els;
}

export default {
  id: 'telescope',
  name: 'The observatory',
  flavor: [
    { en: ['The Observatory', 'A brass telescope pokes out of a slit in the dome. The sky is clear tonight.'],
      fr: ['L\'Observatoire', 'Un télescope en laiton sort d\'une fente de la coupole. Le ciel est clair ce soir.'] },
    { en: ['The Roof Garden', 'Deckchairs, a thermos of cocoa, and a telescope pointed at the stars.'],
      fr: ['Le Jardin sur le toit', 'Des transats, un thermos de chocolat chaud, et un télescope pointé vers les étoiles.'] },
    { en: ['The Astronomer\'s Tower', 'Charts everywhere, and a newspaper clipping: "Comet visible tonight, if you know where to look".'],
      fr: ['La Tour de l\'astronome', 'Des cartes partout, et une coupure de journal : « Comète visible ce soir, pour qui sait où regarder ».'] },
  ],
  generate,
  answer,
  answerText: (d) => `Comet at (${d.smudges[d.comet].join(', ')}) on a ${W}×${H} sky`,
  check,
  solverHint: (d) => tr(T).solver(d.flip),
  guideHint: (d) => tr(T).guide(d.flip),

  renderSolver(d, ctx) {
    const L = tr(T);
    let c = [...d.start];
    let calm = 0;
    let done = false;
    const svg = s('svg', { class: `tl-view${d.flip ? ' flipped' : ''}` }, s('rect', { x: 0, y: 0, width: W, height: H, class: 'tl-night' }), sky(d, false));
    const place = () => svg.setAttribute('viewBox', `${(c[0] - R).toFixed(1)} ${(c[1] - R).toFixed(1)} ${2 * R} ${2 * R}`);
    const move = (dx, dy) => {
      c = [Math.max(R * 0.4, Math.min(W - R * 0.4, c[0] + dx)), Math.max(R * 0.4, Math.min(H - R * 0.4, c[1] + dy))];
      place();
    };
    let drag = null;
    const scope = h('div', {
      class: 'tl-scope',
      onpointerdown: (e) => { drag = [e.clientX, e.clientY]; try { scope.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ } },
      onpointermove: (e) => {
        if (!drag) return;
        const k = (2 * R) / scope.clientWidth;
        const f = d.flip ? -1 : 1; // the sky follows the finger
        move(-(e.clientX - drag[0]) * k * f, -(e.clientY - drag[1]) * k * f);
        drag = [e.clientX, e.clientY];
      },
      onpointerup: () => { drag = null; },
      onpointercancel: () => { drag = null; },
    }, svg);
    const pad = dpad(['U', 'L', 'R', 'D'], (dir) => {
      const [x, y] = STEP[dir];
      const f = d.flip ? -1 : 1; // arrows move the view the way they point on screen
      move(x * 10 * f, y * 10 * f);
    });
    const photo = h('button', { class: 'btn primary', onclick: () => {
      audio.unlock();
      if (done || Date.now() < calm) return;
      const hit = d.smudges.findIndex((m) => d2(m, c) <= 25);
      if (hit === d.comet) {
        done = true;
        audio.success();
        scope.classList.add('flash');
        ctx.toast(L.comet);
        setTimeout(() => ctx.solve(), 900);
      } else if (hit >= 0) {
        audio.fail();
        shake(scope);
        ctx.mistake();
        ctx.toast(L.galaxy);
        calm = Date.now() + 1500;
      } else {
        audio.click();
        ctx.toast(L.none);
      }
    } }, L.photo);
    place();
    return h('div', { class: 'puzzle telescope' }, scope, h('div', { class: 'tl-controls' }, pad, photo),
      note(h('p', { class: 'small' }, L.solverNote)));
  },

  renderGuide(d) {
    const L = tr(T);
    const names = d.patterns.map((p) => {
      const ys = p.stars.map((q) => q[1]);
      const below = Math.max(...ys) + 7 < H - 2;
      return s('text', { x: p.c[0], y: below ? Math.max(...ys) + 7 : Math.min(...ys) - 3.5, class: 'tl-name', 'text-anchor': 'middle' }, tr(PATTERNS[p.kind].name));
    });
    const [cx, cy] = d.smudges[d.comet];
    return h('div', { class: 'puzzle telescope' },
      note(h('h3', {}, L.chart),
        s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'tl-chart' },
          s('rect', { x: 0, y: 0, width: W, height: H, rx: 4, class: 'tl-night' }),
          sky(d, true), names,
          s('circle', { cx, cy, r: 8, class: 'tl-ring' }),
          s('text', { x: cx, y: cy - 10, class: 'tl-name comet', 'text-anchor': 'middle' }, L.comet1)),
        h('p', { class: 'small' }, L.guideNote)));
  },
};
