// The balance: the solver has a parcel of known weight on a scale and a row
// of animal figurines; the guide has the ledger of figurine weights, given
// directly or as relations ("the fox weighs 2 more than the frog").
import { h, s, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { range } from '../rng.js';

const ICONS = ['🦉', '🐸', '🐌', '🦔', '🐢', '🦆', '🐇', '🦊'];

const T = {
  en: {
    names: ['the owl', 'the frog', 'the snail', 'the hedgehog', 'the turtle', 'the duck', 'the rabbit', 'the fox'],
    direct: (a, v) => `${a} weighs ${v}.`,
    plus: (a, b, k) => `${a} weighs ${k} more than ${b}.`,
    twice: (a, b) => `${a} weighs twice as much as ${b}.`,
    sum: (a, b, c) => `${a} weighs as much as ${b} and ${c} together.`,
    solver: (w) => `The parcel on the left weighs ${w}. Put figurines on the right pan so the scale balances. Your partner knows what each figurine weighs.`,
    guide: 'You have the ledger of figurine weights. Help your partner pick figurines that weigh exactly as much as their parcel.',
    tap: 'Tap figurines to put them on the scale (tap again to take them off).',
    go: 'Let go of the scale',
    heavy: 'The parcel side drops: not heavy enough yet.',
    light: 'The figurines side drops: too heavy.',
    ledger: 'Ledger of weights',
  },
  fr: {
    names: ['le hibou', 'la grenouille', 'l\'escargot', 'le hérisson', 'la tortue', 'le canard', 'le lapin', 'le renard'],
    direct: (a, v) => `${a} pèse ${v}.`,
    plus: (a, b, k) => `${a} pèse ${k} de plus que ${b}.`,
    twice: (a, b) => `${a} pèse deux fois plus que ${b}.`,
    sum: (a, b, c) => `${a} pèse autant que ${b} et ${c} réunis.`,
    solver: (w) => `Le colis à gauche pèse ${w}. Pose des figurines sur le plateau de droite pour équilibrer la balance. Ton partenaire connaît le poids de chaque figurine.`,
    guide: 'Tu as le registre des poids des figurines. Aide ton partenaire à choisir des figurines qui pèsent exactement autant que son colis.',
    tap: 'Touche les figurines pour les poser sur la balance (touche encore pour les retirer).',
    go: 'Lâcher la balance',
    heavy: 'Le côté du colis descend : pas encore assez lourd.',
    light: 'Le côté des figurines descend : trop lourd.',
    ledger: 'Registre des poids',
  },
};

const capFirst = (str) => str.charAt(0).toUpperCase() + str.slice(1);

function generate(rng, level) {
  const k = [5, 6, 6][level];
  const derivedCount = [0, 2, 3][level];
  for (;;) {
    const figures = rng.sample(range(ICONS.length), k);
    const values = {};
    const ledger = [];
    let ok = true;
    for (let i = 0; i < k; i++) {
      const f = figures[i];
      const defined = figures.slice(0, i);
      const used = Object.values(values);
      if (i < k - derivedCount) {
        let v;
        do v = rng.int(1, 9);
        while (used.includes(v));
        values[f] = v;
        ledger.push({ type: 'direct', a: f, v });
        continue;
      }
      // Derived from already-known weights.
      let entry = null;
      for (let tries = 0; tries < 40 && !entry; tries++) {
        const type = rng.pick(level === 2 ? ['plus', 'twice', 'sum', 'sum'] : ['plus', 'twice']);
        const b = rng.pick(defined);
        let v;
        let e;
        if (type === 'plus') {
          const plus = rng.int(1, 4);
          v = values[b] + plus;
          e = { type, a: f, b, k: plus };
        } else if (type === 'twice') {
          v = values[b] * 2;
          e = { type, a: f, b };
        } else {
          const c = rng.pick(defined.filter((x) => x !== b));
          if (c === undefined) continue;
          v = values[b] + values[c];
          e = { type, a: f, b, c };
        }
        if (v <= 16 && !used.includes(v)) {
          values[f] = v;
          entry = e;
        }
      }
      if (!entry) {
        ok = false;
        break;
      }
      ledger.push(entry);
    }
    if (!ok) continue;
    const size = [2, rng.int(2, 3), 3][level];
    const pick = rng.sample(figures, size);
    const target = pick.reduce((sum, f) => sum + values[f], 0);
    // The solver's shelf shows the figurines in a different order than the ledger.
    return { shelf: rng.shuffle(figures), values, ledger, target };
  }
}

const weigh = (d, sel) => sel.reduce((sum, f) => sum + d.values[f], 0);

function answer(d) {
  const n = d.shelf.length;
  for (let m = 1; m < 1 << n; m++) {
    const sel = d.shelf.filter((_, i) => m & (1 << i));
    if (weigh(d, sel) === d.target) return sel;
  }
  return [];
}

const check = (d, sel) => weigh(d, sel) === d.target;

function ledgerText(e) {
  const L = tr(T);
  const n = (f) => L.names[f];
  switch (e.type) {
    case 'direct': return capFirst(L.direct(n(e.a), e.v));
    case 'plus': return capFirst(L.plus(n(e.a), n(e.b), e.k));
    case 'twice': return capFirst(L.twice(n(e.a), n(e.b)));
    default: return capFirst(L.sum(n(e.a), n(e.b), n(e.c)));
  }
}

export default {
  id: 'balance',
  name: 'The balance',
  flavor: [
    { en: ['The Post Office', 'A parcel must be weighed before the hatch will open. The weights are… animals?'],
      fr: ['Le Bureau de poste', 'Un colis doit être pesé avant que le guichet s\'ouvre. Les poids sont… des animaux ?'] },
    { en: ['The Toy Workshop', 'Carved wooden figurines and an old brass scale on the workbench.'],
      fr: ['L\'Atelier de jouets', 'Des figurines en bois sculpté et une vieille balance en laiton sur l\'établi.'] },
    { en: ['The Apothecary', 'Everything here must be weighed exactly. The scale is very strict.'],
      fr: ['L\'Apothicairerie', 'Ici, tout doit être pesé au gramme près. La balance est très stricte.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Put ${answer(d).map((f) => ICONS[f]).join(' ')} on the pan (any set weighing ${d.target} works).`,
  check,
  solverHint: (d) => tr(T).solver(d.target),
  guideHint: () => tr(T).guide,
  _ledgerText: ledgerText,

  renderSolver(d, ctx) {
    const L = tr(T);
    const selected = new Set();
    const leftPan = s('g', {});
    const rightPan = s('g', {});
    const beam = s('line', { x1: 30, y1: 34, x2: 170, y2: 34, class: 'scale-beam' });
    const rightItems = s('text', { x: 0, y: -6, class: 'scale-items', 'text-anchor': 'middle' });
    const pan = (g, content) => {
      g.append(
        s('line', { x1: -22, y1: 22, x2: 0, y2: -30, class: 'scale-string' }),
        s('line', { x1: 22, y1: 22, x2: 0, y2: -30, class: 'scale-string' }),
        s('path', { d: 'M-30 22 Q0 40 30 22 Z', class: 'scale-pan' }),
        content);
    };
    pan(leftPan, s('g', {},
      s('text', { x: 0, y: 16, class: 'scale-parcel', 'text-anchor': 'middle' }, '📦'),
      s('text', { x: 0, y: -4, class: 'scale-label', 'text-anchor': 'middle' }, String(d.target))));
    pan(rightPan, s('g', { transform: 'translate(0 18)' }, rightItems));
    const svg = s('svg', { viewBox: '0 0 200 140', class: 'scale' },
      s('path', { d: 'M100 34 L100 128 M74 128 H126', class: 'scale-stand' }),
      s('path', { d: 'M92 26 L100 16 L108 26 Z', class: 'scale-stand' }),
      beam, leftPan, rightPan,
      s('circle', { cx: 100, cy: 34, r: 4, class: 'scale-pin' }));

    let angle = 0;
    const place = (a) => {
      const rad = (a * Math.PI) / 180;
      const dx = 70 * Math.cos(rad);
      const dy = 70 * Math.sin(rad);
      beam.setAttribute('x1', 100 - dx);
      beam.setAttribute('y1', 34 - dy);
      beam.setAttribute('x2', 100 + dx);
      beam.setAttribute('y2', 34 + dy);
      leftPan.setAttribute('transform', `translate(${100 - dx} ${64 - dy})`);
      rightPan.setAttribute('transform', `translate(${100 + dx} ${64 + dy})`);
    };
    const tilt = (to) => {
      const from = angle;
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / 500);
        angle = from + (to - from) * (1 - (1 - k) ** 3);
        place(angle);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    place(0);

    const buttons = d.shelf.map((f) => {
      const b = h('button', { class: 'figurine' }, ICONS[f]);
      b.addEventListener('click', () => {
        audio.unlock();
        audio.click();
        if (selected.has(f)) selected.delete(f);
        else selected.add(f);
        b.classList.toggle('on', selected.has(f));
        rightItems.textContent = d.shelf.filter((x) => selected.has(x)).map((x) => ICONS[x]).join('');
        tilt(0);
      });
      return b;
    });
    const go = h('button', {
      class: 'btn primary',
      onclick: () => {
        const w = weigh(d, [...selected]);
        if (w === d.target) {
          tilt(0);
          ctx.solve();
          return;
        }
        audio.fail();
        ctx.mistake();
        tilt(w < d.target ? -12 : 12);
        shake(go);
        ctx.toast(w < d.target ? L.heavy : L.light);
        cooldown(go, 2);
      },
    }, L.go);
    return h('div', { class: 'puzzle balance' }, svg,
      h('p', { class: 'small center' }, L.tap),
      h('div', { class: 'figurines' }, buttons), go);
  },

  renderGuide(d) {
    return note(
      h('h3', {}, tr(T).ledger),
      h('ul', { class: 'clues ledger' }, d.ledger.map((e) => h('li', {}, h('span', { class: 'ledger-icon' }, ICONS[e.a]), ' ', ledgerText(e)))),
    );
  },
};
