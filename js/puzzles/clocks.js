// Tea clocks: the solver sees one or more analog clocks (and sets the tea
// clock); the guide has the hostess's note saying which clock to read and how
// much time to add or take away.
import { h, s, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';

const FRAMES = ['brass', 'silver', 'wood'];
const FRAME_COLORS = { brass: '#d9ab45', silver: '#c9cdd8', wood: '#99673a' };

const T = {
  en: {
    frame: { brass: 'brass', silver: 'silver', wood: 'wooden' },
    clockName: (f) => `The ${f} clock`,
    read: (f) => `Start from the time on the ${f} clock.`,
    dur: (hh, mm) => [hh && `${hh} hour${hh > 1 ? 's' : ''}`, mm && `${mm} minutes`].filter(Boolean).join(' and '),
    later: (d) => `Add ${d}.`,
    earlier: (d) => `Take away ${d}.`,
    serve: 'That is tea time: set the tea clock to it.',
    solver: (n) => `Your partner has the hostess's note about tea time. Tell them what ${n > 1 ? 'your clocks show' : 'your clock shows'}, then set the tea clock and ring for tea.`,
    guide: 'You have the hostess\'s note. Ask your partner what their clock says, work out tea time together, and have them set the tea clock.',
    tea: 'Tea clock',
    hour: 'Hour',
    minutes: 'Minutes',
    go: 'Ring for tea',
    wrong: 'Nobody comes. That can\'t be tea time.',
    noteTitle: 'The hostess\'s note',
  },
  fr: {
    frame: { brass: 'en laiton', silver: 'argentée', wood: 'en bois' },
    clockName: (f) => `L'horloge ${f}`,
    read: (f) => `Pars de l'heure de l'horloge ${f}.`,
    dur: (hh, mm) => [hh && `${hh} heure${hh > 1 ? 's' : ''}`, mm && `${mm} minutes`].filter(Boolean).join(' et '),
    later: (d) => `Ajoute ${d}.`,
    earlier: (d) => `Retire ${d}.`,
    serve: 'C\'est l\'heure du thé : règle l\'horloge du thé dessus.',
    solver: (n) => `Ton partenaire a le mot de la maîtresse de maison sur l'heure du thé. Dis-lui ce qu'${n > 1 ? 'indiquent tes horloges' : 'indique ton horloge'}, puis règle l'horloge du thé et sonne.`,
    guide: 'Tu as le mot de la maîtresse de maison. Demande à ton partenaire l\'heure de son horloge, calculez ensemble l\'heure du thé, et fais-lui régler l\'horloge du thé.',
    tea: 'Horloge du thé',
    hour: 'Heure',
    minutes: 'Minutes',
    go: 'Sonner pour le thé',
    wrong: 'Personne ne vient. Ce n\'est pas l\'heure du thé.',
    noteTitle: 'Le mot de la maîtresse de maison',
  },
};

function generate(rng, level) {
  const n = [1, 3, 3][level];
  const clocks = rng.sample(FRAMES, n).map((frame) => ({ frame, h: rng.int(1, 12), m: rng.int(0, 11) * 5 }));
  const target = rng.int(0, n - 1);
  const steps = [];
  for (let k = 0; k < (level === 2 ? 2 : 1); k++) {
    const sign = level === 0 ? 1 : rng.pick([1, -1]);
    let hh = rng.int(0, 3);
    const mm = level === 0 ? rng.pick([0, 15, 30, 45]) : rng.int(1, 11) * 5;
    if (!hh && !mm) hh = 1;
    steps.push({ sign, h: hh, m: mm });
  }
  return { clocks, target, steps };
}

function answer(d) {
  const c = d.clocks[d.target];
  let total = (c.h % 12) * 60 + c.m;
  for (const st of d.steps) total += st.sign * (st.h * 60 + st.m);
  total = ((total % 720) + 720) % 720;
  return { h: Math.floor(total / 60) || 12, m: total % 60 };
}

const check = (d, a) => {
  const ans = answer(d);
  return a.h === ans.h && a.m === ans.m;
};

function clockSvg(frame, hh, mm, size = 120) {
  const hand = (deg, len, width, cls) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return s('line', { x1: 50, y1: 50, x2: 50 + len * Math.cos(a), y2: 50 + len * Math.sin(a), 'stroke-width': width, class: cls });
  };
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i * 30 * Math.PI) / 180;
    return s('line', {
      x1: 50 + 34 * Math.sin(a), y1: 50 - 34 * Math.cos(a), x2: 50 + 38 * Math.sin(a), y2: 50 - 38 * Math.cos(a),
      class: 'clock-tick', 'stroke-width': i % 3 ? 1.2 : 2.4,
    });
  });
  const nums = [[12, 50, 22], [3, 79, 53], [6, 50, 83], [9, 21, 53]].map(([t, x, y]) => s('text', { x, y, class: 'clock-num', 'text-anchor': 'middle' }, String(t)));
  const svg = s('svg', { viewBox: '0 0 100 100', width: size, height: size, class: 'clock' },
    s('circle', { cx: 50, cy: 50, r: 47, fill: FRAME_COLORS[frame], class: 'clock-frame' }),
    s('circle', { cx: 50, cy: 50, r: 40, class: 'clock-face' }),
    ticks, nums);
  const hands = s('g', {});
  svg.append(hands, s('circle', { cx: 50, cy: 50, r: 2.6, class: 'clock-pin' }));
  const set = (h2, m2) => hands.replaceChildren(
    hand((h2 % 12) * 30 + m2 * 0.5, 20, 4.2, 'clock-hand'),
    hand(m2 * 6, 31, 2.2, 'clock-hand'));
  set(hh, mm);
  svg.setTime = set;
  return svg;
}

export default {
  id: 'clocks',
  name: 'Tea clocks',
  flavor: [
    { en: ['The Tea Room', 'Cups are laid out, the kettle is warm. Only the time is missing.'],
      fr: ['Le Salon de thé', 'Les tasses sont prêtes, la bouilloire est chaude. Il ne manque que l\'heure.'] },
    { en: ['The Clock Gallery', 'Clocks on every wall, all ticking at slightly different speeds.'],
      fr: ['La Galerie des horloges', 'Des horloges sur chaque mur, qui font tic-tac à des vitesses légèrement différentes.'] },
    { en: ['The Butler\'s Pantry', 'The bell for tea is connected to a very fussy clock.'],
      fr: ['L\'Office du majordome', 'La sonnette du thé est reliée à une horloge très pointilleuse.'] },
  ],
  generate,
  answer,
  check,
  solverHint: (d) => tr(T).solver(d.clocks.length),
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    const L = tr(T);
    let hh = 12;
    let mm = 0;
    const tea = clockSvg('silver', hh, mm, 150);
    const readout = h('div', { class: 'clock-readout' });
    const draw = () => {
      tea.setTime(hh, mm);
      readout.textContent = `${hh}:${String(mm).padStart(2, '0')}`;
    };
    const bump = (dh, dm) => () => {
      audio.unlock();
      audio.click();
      hh = ((hh - 1 + dh + 12) % 12) + 1;
      mm = (mm + dm + 60) % 60;
      draw();
    };
    draw();
    const go = h('button', {
      class: 'btn primary',
      onclick: () => {
        if (check(d, { h: hh, m: mm })) {
          ctx.solve();
          return;
        }
        audio.fail();
        ctx.mistake();
        shake(tea);
        ctx.toast(L.wrong);
        cooldown(go, 3);
      },
    }, L.go);
    const stepper = (label, minus, plus) => h('div', { class: 'stepper' },
      h('button', { class: 'key', onclick: minus }, '−'), h('span', {}, label), h('button', { class: 'key', onclick: plus }, '+'));
    return h('div', { class: 'puzzle clocks' },
      h('div', { class: 'clock-wall' }, d.clocks.map((c) => h('figure', {},
        clockSvg(c.frame, c.h, c.m, d.clocks.length > 1 ? 104 : 150),
        h('figcaption', {}, L.clockName(L.frame[c.frame]))))),
      h('div', { class: 'tea-clock' }, h('h3', {}, `☕ ${L.tea}`), tea, readout,
        h('div', { class: 'row' }, stepper(L.hour, bump(-1, 0), bump(1, 0)), stepper(L.minutes, bump(0, -5), bump(0, 5)))),
      go);
  },

  renderGuide(d) {
    const L = tr(T);
    return note(
      h('h3', {}, L.noteTitle),
      h('ol', { class: 'directions' },
        h('li', {}, L.read(L.frame[d.clocks[d.target].frame])),
        d.steps.map((st) => h('li', {}, (st.sign > 0 ? L.later : L.earlier)(L.dur(st.h, st.m)))),
        h('li', {}, L.serve)),
    );
  },
};
