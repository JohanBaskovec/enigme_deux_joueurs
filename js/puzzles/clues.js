// Split clues: a safe code is described by a handful of clues, shared between
// both players. Together the clues give exactly one code; neither half does.
import { h } from '../ui.js';
import { keypad, note } from '../widgets.js';
import { range } from '../rng.js';
import { tr } from '../i18n.js';

const ORD = {
  en: ['first', 'second', 'third', 'fourth'],
  fr: ['premier', 'deuxième', 'troisième', 'quatrième'],
};

function evalClue(c, code) {
  const sum = code.reduce((a, b) => a + b, 0);
  switch (c.k) {
    case 'par': return code[c.i] % 2 === c.v;
    case 'gt': return code[c.i] > c.n;
    case 'lt': return code[c.i] < c.n;
    case 'cmp': return c.op === '>' ? code[c.i] > code[c.j] : c.op === '<' ? code[c.i] < code[c.j] : code[c.i] === code[c.j];
    case 'pairsum': return code[c.i] + code[c.j] === c.s;
    case 'diff': return code[c.i] - code[c.j] === c.d;
    case 'sum': return sum === c.s;
    case 'sumpar': return sum % 2 === c.v;
    case 'has': return code.includes(c.d);
    case 'not': return !code.includes(c.d);
    case 'distinct': return (new Set(code).size === code.length) === c.v;
    case 'maxpos': return code.every((x, i) => i === c.i || x < code[c.i]);
    default: return false;
  }
}

const CLUE_TEXT = {
  en: (c, o) => {
    switch (c.k) {
      case 'par': return `The ${o[c.i]} digit is ${c.v ? 'odd' : 'even'}.`;
      case 'gt': return `The ${o[c.i]} digit is bigger than ${c.n}.`;
      case 'lt': return `The ${o[c.i]} digit is smaller than ${c.n}.`;
      case 'cmp': return c.op === '='
        ? `The ${o[c.i]} and ${o[c.j]} digits are the same.`
        : `The ${o[c.i]} digit is ${c.op === '>' ? 'bigger' : 'smaller'} than the ${o[c.j]} digit.`;
      case 'pairsum': return `The ${o[c.i]} and ${o[c.j]} digits add up to ${c.s}.`;
      case 'diff': return `The ${o[c.i]} digit is exactly ${c.d} more than the ${o[c.j]}.`;
      case 'sum': return `All the digits add up to ${c.s}.`;
      case 'sumpar': return `All the digits add up to an ${c.v ? 'odd' : 'even'} number.`;
      case 'has': return `There is at least one ${c.d} in the code.`;
      case 'not': return `There is no ${c.d} in the code.`;
      case 'distinct': return c.v ? 'No digit appears twice.' : 'At least one digit appears more than once.';
      case 'maxpos': return `The ${o[c.i]} digit is bigger than all the others.`;
      default: return '';
    }
  },
  fr: (c, o) => {
    switch (c.k) {
      case 'par': return `Le ${o[c.i]} chiffre est ${c.v ? 'impair' : 'pair'}.`;
      case 'gt': return `Le ${o[c.i]} chiffre est plus grand que ${c.n}.`;
      case 'lt': return `Le ${o[c.i]} chiffre est plus petit que ${c.n}.`;
      case 'cmp': return c.op === '='
        ? `Le ${o[c.i]} et le ${o[c.j]} chiffre sont identiques.`
        : `Le ${o[c.i]} chiffre est plus ${c.op === '>' ? 'grand' : 'petit'} que le ${o[c.j]}.`;
      case 'pairsum': return `Le ${o[c.i]} et le ${o[c.j]} chiffre font ${c.s} à eux deux.`;
      case 'diff': return `Le ${o[c.i]} chiffre vaut exactement ${c.d} de plus que le ${o[c.j]}.`;
      case 'sum': return `La somme de tous les chiffres vaut ${c.s}.`;
      case 'sumpar': return `La somme de tous les chiffres est ${c.v ? 'impaire' : 'paire'}.`;
      case 'has': return `Il y a au moins un ${c.d} dans le code.`;
      case 'not': return `Il n'y a aucun ${c.d} dans le code.`;
      case 'distinct': return c.v ? 'Aucun chiffre n\'apparaît deux fois.' : 'Au moins un chiffre apparaît plusieurs fois.';
      case 'maxpos': return `Le ${o[c.i]} chiffre est plus grand que tous les autres.`;
      default: return '';
    }
  },
};

export const clueText = (c) => tr(CLUE_TEXT)(c, tr(ORD));

const T = {
  en: {
    solver: (L) => `Half of the clues to this ${L}-digit code are yours; your partner has the rest. Share them and work out the code together. Digits go from 1 to 9.`,
    guide: (L) => `Half of the clues to a ${L}-digit code are yours; your partner has the rest and the keypad. Share them and reason it out. Digits go from 1 to 9.`,
    wrong: 'The dial clicks back to zero.',
    yours: 'Your clues',
  },
  fr: {
    solver: (L) => `Tu as la moitié des indices de ce code à ${L} chiffres ; ton partenaire a le reste. Partagez-les et trouvez le code ensemble. Les chiffres vont de 1 à 9.`,
    guide: (L) => `Tu as la moitié des indices d\'un code à ${L} chiffres ; ton partenaire a le reste et le clavier. Partagez-les et raisonnez ensemble. Les chiffres vont de 1 à 9.`,
    wrong: 'La molette revient à zéro avec un déclic.',
    yours: 'Tes indices',
  },
};

/** Every clue that is true for the secret. */
function trueClues(code) {
  const L = code.length;
  const out = [];
  const sum = code.reduce((a, b) => a + b, 0);
  for (let i = 0; i < L; i++) {
    out.push({ k: 'par', i, v: code[i] % 2 });
    for (let n = 2; n <= 8; n++) {
      if (code[i] > n) out.push({ k: 'gt', i, n });
      if (code[i] < n) out.push({ k: 'lt', i, n });
    }
    if (code.every((x, j) => j === i || x < code[i])) out.push({ k: 'maxpos', i });
    for (let j = 0; j < L; j++) {
      if (i === j) continue;
      if (i < j) {
        out.push({ k: 'cmp', i, j, op: code[i] > code[j] ? '>' : code[i] < code[j] ? '<' : '=' });
        out.push({ k: 'pairsum', i, j, s: code[i] + code[j] });
      }
      if (code[i] - code[j] > 0) out.push({ k: 'diff', i, j, d: code[i] - code[j] });
    }
  }
  out.push({ k: 'sum', s: sum });
  out.push({ k: 'sumpar', v: sum % 2 });
  for (let d = 1; d <= 9; d++) out.push({ k: code.includes(d) ? 'has' : 'not', d });
  out.push({ k: 'distinct', v: new Set(code).size === L });
  return out;
}

function allCodes(L) {
  let codes = [[]];
  for (let i = 0; i < L; i++) codes = codes.flatMap((c) => range(9).map((d) => [...c, d + 1]));
  return codes;
}

const solutions = (codes, clues) => codes.filter((code) => clues.every((c) => evalClue(c, code)));

function generate(rng, level) {
  const L = level === 2 ? 4 : 3;
  const maxClues = level === 2 ? 8 : 7;
  const codes = allCodes(L);
  for (;;) {
    const secret = range(L).map(() => rng.int(1, 9));
    let pool = rng.shuffle(trueClues(secret));
    let cand = codes;
    let chosen = [];
    for (const c of pool) {
      const next = cand.filter((code) => evalClue(c, code));
      // Skip clues that give too much away in one go.
      if (next.length === cand.length || (cand.length > 40 && next.length < cand.length / 8)) continue;
      chosen.push(c);
      cand = next;
      if (cand.length === 1) break;
    }
    if (cand.length !== 1) continue;
    // Drop clues that aren't needed. Every remaining clue is then essential,
    // so any half of them alone leaves more than one possible code.
    for (const c of rng.shuffle(chosen)) {
      const without = chosen.filter((x) => x !== c);
      if (solutions(codes, without).length === 1) chosen = without;
    }
    if (chosen.length < 4 || chosen.length > maxClues) continue;
    pool = rng.shuffle(chosen);
    const mine = pool.filter((_, i) => i % 2 === 0);
    const theirs = pool.filter((_, i) => i % 2 === 1);
    return { L, secret, solver: mine, guide: theirs };
  }
}

const answer = (d) => d.secret.join('');
const check = (d, v) => v === answer(d);

function clueList(clues) {
  return h('ul', { class: 'clues' }, clues.map((c) => h('li', {}, clueText(c))));
}

export default {
  id: 'clues',
  name: 'Split clues',
  _eval: evalClue,
  flavor: [
    { en: ['The Study', 'A heavy safe behind a painting. Notes are scattered across the desk.'],
      fr: ['Le Bureau', 'Un lourd coffre-fort derrière un tableau. Des notes traînent sur le bureau.'] },
    { en: ['The Attic', 'A locked trunk under the rafters, and scraps of paper pinned to the beams.'],
      fr: ['Le Grenier', 'Une malle verrouillée sous les combles, et des bouts de papier épinglés aux poutres.'] },
    { en: ['The Kitchen', 'The pantry has a combination lock. Recipe cards hint at the code.'],
      fr: ['La Cuisine', 'Le garde-manger a un cadenas à code. Des fiches recettes donnent des indices.'] },
  ],
  generate,
  answer,
  check,
  solverHint: (d) => tr(T).solver(d.L),
  guideHint: (d) => tr(T).guide(d.L),

  renderSolver(d, ctx) {
    return h('div', { class: 'puzzle clues-p' },
      note(h('h3', {}, tr(T).yours), clueList(d.solver)),
      keypad({
        length: d.L,
        penalty: 3,
        onSubmit: (v) => {
          if (check(d, v)) {
            ctx.solve();
            return true;
          }
          ctx.mistake();
          ctx.toast(tr(T).wrong);
          return false;
        },
      }));
  },

  renderGuide(d) {
    return note(h('h3', {}, tr(T).yours), clueList(d.guide));
  },
};
