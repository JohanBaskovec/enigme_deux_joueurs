// Mechanism manual: the solver sees a machine (casing color, lamps, knob,
// serial number) and sets its dials; the guide holds the rulebook.
import { h, s, cap, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import { shapeSvg, PALETTE } from '../art.js';
import * as audio from '../audio.js';
import { tr, colorName, shapeName } from '../i18n.js';

const CASINGS = ['red', 'blue', 'green', 'yellow'];
const KNOBS = ['round', 'square', 'triangular'];
const SYMBOLS = ['star', 'diamond', 'circle', 'triangle'];
const SYMBOL_COLORS = { star: 'yellow', diamond: 'blue', circle: 'green', triangle: 'red' };
const LETTERS = 'BCDFGHKLMNPRSTVWXAEIOU';

const PREDICATES = {
  color: { make: (r) => ({ v: r.pick(CASINGS) }), test: (p, m) => m.color === p.v },
  notColor: { make: (r) => ({ v: r.pick(CASINGS) }), test: (p, m) => m.color !== p.v },
  litGt: { make: (r) => ({ v: r.int(1, 3) }), test: (p, m) => m.lit > p.v },
  litEven: { make: () => ({}), test: (p, m) => m.lit % 2 === 0 },
  vowel: { make: () => ({}), test: (p, m) => /[AEIOU]/.test(m.serial) },
  lastOdd: { make: () => ({}), test: (p, m) => Number(m.serial[m.serial.length - 1]) % 2 === 1 },
  hasDigit: { make: (r) => ({ v: r.int(1, 9) }), test: (p, m) => m.serial.includes(String(p.v)) },
  knob: { make: (r) => ({ v: r.pick(KNOBS) }), test: (p, m) => m.knob === p.v },
};

const T = {
  en: {
    pred: {
      color: (p) => `the casing is ${colorName(p.v)}`,
      notColor: (p) => `the casing is not ${colorName(p.v)}`,
      litGt: (p) => `more than ${p.v} lamps are lit`,
      litEven: () => 'an even number of lamps are lit (zero is even)',
      vowel: () => 'the serial number contains a vowel',
      lastOdd: () => 'the serial number ends in an odd digit',
      hasDigit: (p) => `the serial number contains a ${p.v}`,
      knob: (p) => `the knob is ${p.v}`,
    },
    first: 'If',
    elseIf: 'Otherwise, if',
    otherwise: 'Otherwise: ',
    always: 'Always: ',
    dial: (i) => `Dial ${i}`,
    solver: 'Your partner has the manual for this machine. Answer their questions about it, set each dial to what they say, then pull the lever.',
    guide: 'You hold the machine\'s manual. Ask your partner about their machine and tell them how to set each dial.',
    wrong: 'The machine sputters and jams for a moment.',
    pull: 'Pull the lever',
    tap: 'Tap a dial to turn it.',
    manual: 'Machine manual',
    firstTrue: 'For each dial, use the first rule that is true.',
  },
  fr: {
    pred: {
      color: (p) => `le boîtier est ${colorName(p.v)}`,
      notColor: (p) => `le boîtier n'est pas ${colorName(p.v)}`,
      litGt: (p) => `plus de ${p.v} voyants sont allumés`,
      litEven: () => 'un nombre pair de voyants est allumé (zéro est pair)',
      vowel: () => 'le numéro de série contient une voyelle',
      lastOdd: () => 'le numéro de série finit par un chiffre impair',
      hasDigit: (p) => `le numéro de série contient un ${p.v}`,
      knob: (p) => `le bouton est ${{ round: 'rond', square: 'carré', triangular: 'triangulaire' }[p.v]}`,
    },
    first: 'Si',
    elseIf: 'Sinon, si',
    otherwise: 'Sinon : ',
    always: 'Toujours : ',
    dial: (i) => `Cadran ${i}`,
    solver: 'Ton partenaire a le manuel de cette machine. Réponds à ses questions, règle chaque cadran comme il te le dit, puis tire le levier.',
    guide: 'Tu as le manuel de la machine. Pose des questions à ton partenaire sur sa machine et dis-lui comment régler chaque cadran.',
    wrong: 'La machine crachote et se bloque un instant.',
    pull: 'Tirer le levier',
    tap: 'Touche un cadran pour le tourner.',
    manual: 'Manuel de la machine',
    firstTrue: 'Pour chaque cadran, applique la première règle qui est vraie.',
  },
};
const GROUPS = {
  casing: ['color', 'notColor'],
  lamps: ['litGt', 'litEven'],
  serial: ['vowel', 'lastOdd', 'hasDigit'],
  knob: ['knob'],
};

const predText = (p) => tr(T).pred[p.kind](p);
const predTest = (p, m) => PREDICATES[p.kind].test(p, m);

function generate(rng, level) {
  for (;;) {
    const machine = {
      color: rng.pick(CASINGS),
      lit: rng.int(0, 5),
      knob: rng.pick(KNOBS),
      serial: `${rng.pick(LETTERS)}${rng.int(1, 9)}-${rng.pick(LETTERS)}${rng.int(0, 9)}${rng.int(1, 9)}`,
    };
    const dialCount = [2, 3, 3][level];
    const ruleCount = [1, 2, 3][level];
    const dials = [];
    for (let i = 0; i < dialCount; i++) {
      // One rule per machine part (casing, lamps, serial, knob) so no rule is
      // made pointless by an earlier one, and every outcome is a different
      // symbol.
      const kinds = rng.sample(Object.keys(GROUPS), ruleCount).map((g) => rng.pick(GROUPS[g]));
      const values = rng.shuffle([0, 1, 2, 3]);
      const rules = kinds.map((kind, j) => ({ pred: { kind, ...PREDICATES[kind].make(rng) }, then: values[j] }));
      dials.push({ rules, otherwise: values[ruleCount] });
    }
    const d = { machine, dials };
    // Make sure the machine actually matters: at least one rule must fire.
    const fired = dials.some((dial) => dial.rules.some((r) => predTest(r.pred, machine)));
    if (fired) return d;
  }
}

function answer(d) {
  return d.dials.map((dial) => {
    const hit = dial.rules.find((r) => predTest(r.pred, d.machine));
    return hit ? hit.then : dial.otherwise;
  });
}

const check = (d, values) => answer(d).every((v, i) => v === values[i]);

function machineSvg(m) {
  const lamps = Array.from({ length: 5 }, (_, i) => s('circle', {
    cx: 40 + i * 24, cy: 30, r: 8, class: i < m.lit ? 'lamp lit' : 'lamp',
  }));
  let knob;
  if (m.knob === 'round') knob = s('circle', { cx: 170, cy: 78, r: 13, class: 'knob' });
  else if (m.knob === 'square') knob = s('rect', { x: 157, y: 65, width: 26, height: 26, rx: 2, class: 'knob' });
  else knob = s('path', { d: 'M170 62 L185 90 L155 90 Z', class: 'knob' });
  return s('svg', { viewBox: '0 0 200 120', class: 'machine' },
    s('rect', { x: 6, y: 8, width: 188, height: 104, rx: 12, fill: PALETTE[m.color], class: 'casing' }),
    s('rect', { x: 22, y: 16, width: 116, height: 28, rx: 14, class: 'lamp-bar' }),
    lamps,
    s('rect', { x: 22, y: 62, width: 116, height: 32, rx: 4, class: 'serial-plate' }),
    s('text', { x: 80, y: 84, class: 'serial', 'text-anchor': 'middle' }, m.serial),
    knob);
}

function symbolLabel(i, size = 22) {
  return h('span', { class: 'sym' }, shapeSvg(SYMBOLS[i], SYMBOL_COLORS[SYMBOLS[i]], { size }), cap(shapeName(SYMBOLS[i])));
}

export default {
  id: 'mechanism',
  name: 'Mechanism manual',
  flavor: [
    { en: ['The Workshop', 'A humming contraption blocks the exit. It has dials, lamps and a big lever.'],
      fr: ['L\'Atelier', 'Une machine bourdonnante bloque la sortie. Elle a des cadrans, des voyants et un gros levier.'] },
    { en: ['The Boiler Room', 'Pipes everywhere. The valve machine wants its dials set just right.'],
      fr: ['La Chaufferie', 'Des tuyaux partout. La machine à vapeur veut que ses cadrans soient réglés juste comme il faut.'] },
    { en: ['The Clockmaker\'s Bench', 'A strange clockwork box sits on the bench, ticking politely.'],
      fr: ['L\'Établi de l\'horloger', 'Une étrange boîte à rouages trône sur l\'établi et fait poliment tic-tac.'] },
  ],
  generate,
  answer,
  check,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    const values = d.dials.map(() => 0);
    const dialBtns = d.dials.map((_, i) => {
      const b = h('button', { class: 'dial' });
      const draw = () => b.replaceChildren(h('small', {}, tr(T).dial(i + 1)), shapeSvg(SYMBOLS[values[i]], SYMBOL_COLORS[SYMBOLS[values[i]]], { size: 44 }), h('span', {}, cap(shapeName(SYMBOLS[values[i]]))));
      b.addEventListener('click', () => {
        audio.unlock();
        audio.click();
        values[i] = (values[i] + 1) % 4;
        draw();
      });
      draw();
      return b;
    });
    const svg = machineSvg(d.machine);
    const pull = h('button', {
      class: 'btn primary',
      onclick: () => {
        if (check(d, values)) {
          ctx.solve();
          return;
        }
        audio.fail();
        ctx.mistake();
        shake(svg);
        ctx.toast(tr(T).wrong);
        cooldown(pull, 3);
      },
    }, tr(T).pull);
    return h('div', { class: 'puzzle mechanism' }, svg,
      h('p', { class: 'small center' }, tr(T).tap),
      h('div', { class: 'dials' }, dialBtns), pull);
  },

  renderGuide(d) {
    return note(
      h('h3', {}, tr(T).manual),
      d.dials.map((dial, i) => h('div', { class: 'rule-block' },
        h('h4', {}, tr(T).dial(i + 1)),
        dial.rules.map((r, j) => h('p', {},
          `${j === 0 ? tr(T).first : tr(T).elseIf} ${predText(r.pred)}${tr(T) === T.fr ? ' ' : ''}: `, symbolLabel(r.then))),
        h('p', {}, dial.rules.length ? tr(T).otherwise : tr(T).always, symbolLabel(dial.otherwise)))),
      h('p', { class: 'small' }, tr(T).firstTrue),
    );
  },
};
