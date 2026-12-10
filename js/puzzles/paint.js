// The paint shop (real time): the solver mixes drops of paint in a dark
// cellar and can't see the colour; the guide sees the colour to match and
// the bowl, live, and coaches: "a bit more yellow…". Only the proportions
// count: 2 red + 2 yellow is the same orange as 1 + 1.
import { h } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { needsLink, sendTo, listen } from './live.js';

export const PIGMENTS = {
  red: [0.86, 0.12, 0.12],
  yellow: [1.0, 0.86, 0.1],
  blue: [0.1, 0.3, 0.8],
  white: [1, 1, 1],
  black: [0.12, 0.12, 0.14],
};
const NAMES = {
  en: { red: 'Red', yellow: 'Yellow', blue: 'Blue', white: 'White', black: 'Black' },
  fr: { red: 'Rouge', yellow: 'Jaune', blue: 'Bleu', white: 'Blanc', black: 'Noir' },
};

const T = {
  en: {
    solver: 'The cellar is too dark to see colours. Your partner has the colour the sign must be painted, and can see your bowl. Add drops of paint as they tell you, then paint the sign. Only the proportions count. A wrong colour costs a mistake.',
    guide: 'You have the colour the sign must be painted, and you can see your partner\'s bowl as they mix (they can\'t see colours down there). Tell them what to add. Only the proportions count: 2 red + 2 yellow is the same orange as 1 + 1.',
    empty: 'Empty the bowl',
    paint: 'Paint the sign',
    drops: (n) => (n ? `${n} drop${n > 1 ? 's' : ''} in the bowl` : 'The bowl is empty'),
    wrong: 'Hmm, the sign doesn\'t look right. Not the right colour.',
    done: 'A perfect match!',
    target: 'The sign must be',
    bowl: 'Their bowl now',
    nothing: 'empty',
    pots: 'Their paint pots:',
    solverNote: 'You know what you added, your partner sees the result. Too much of something? Empty the bowl and start again.',
    guideNote: 'Compare the two colours. When they look the same, tell your partner to paint the sign.',
  },
  fr: {
    solver: 'La cave est trop sombre pour voir les couleurs. Ton partenaire a la couleur de l\'enseigne à peindre, et voit ton bol. Ajoute des gouttes de peinture comme il te le dit, puis peins l\'enseigne. Seules les proportions comptent. Une mauvaise couleur coûte une vie.',
    guide: 'Tu as la couleur de l\'enseigne à peindre, et tu vois le bol de ton partenaire pendant qu\'il mélange (il ne voit pas les couleurs dans le noir). Dis-lui quoi ajouter. Seules les proportions comptent : 2 rouges + 2 jaunes donnent le même orange que 1 + 1.',
    empty: 'Vider le bol',
    paint: 'Peindre l\'enseigne',
    drops: (n) => (n ? `${n} goutte${n > 1 ? 's' : ''} dans le bol` : 'Le bol est vide'),
    wrong: 'Hum, l\'enseigne n\'a pas l\'air comme il faut. Pas la bonne couleur.',
    done: 'Exactement la bonne couleur !',
    target: 'L\'enseigne doit être',
    bowl: 'Son bol maintenant',
    nothing: 'vide',
    pots: 'Ses pots de peinture :',
    solverNote: 'Tu sais ce que tu as ajouté, ton partenaire voit le résultat. Trop de quelque chose ? Vide le bol et recommence.',
    guideNote: 'Compare les deux couleurs. Quand elles se ressemblent, dis à ton partenaire de peindre l\'enseigne.',
  },
};

const LEVELS = [
  { pots: ['red', 'yellow', 'blue'], use: 2, max: 3, total: 5 },
  { pots: ['red', 'yellow', 'blue', 'white'], use: 3, max: 3, total: 6 },
  { pots: ['red', 'yellow', 'blue', 'white', 'black'], use: 3, max: 3, total: 7 },
];
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

function generate(rng, level) {
  const cfg = LEVELS[level];
  for (;;) {
    const used = rng.sample(cfg.pots, cfg.use);
    const counts = used.map(() => rng.int(1, cfg.max));
    const total = counts.reduce((a, b) => a + b, 0);
    if (total > cfg.total || counts.reduce(gcd) !== 1) continue;
    if (counts.every((c) => c === counts[0]) && level > 0) continue; // something more interesting than 1 : 1 : 1
    // Mostly white or black would be too pale or too dark to judge.
    const recipe = Object.fromEntries(cfg.pots.map((p) => [p, 0]));
    used.forEach((p, i) => { recipe[p] = counts[i]; });
    if ((recipe.white || 0) * 2 > total || (recipe.black || 0) * 3 > total) continue;
    return { pots: cfg.pots, recipe };
  }
}

const answer = (d) => ({ ...d.recipe });
/** Same proportions? (whole numbers only) */
export function sameMix(a, b, pots) {
  const ta = pots.reduce((s, p) => s + (a[p] || 0), 0);
  const tb = pots.reduce((s, p) => s + (b[p] || 0), 0);
  return ta > 0 && tb > 0 && pots.every((p) => (a[p] || 0) * tb === (b[p] || 0) * ta);
}
// A match is what looks like one: some other mixes come out all but identical.
export const TOL = 9;
const check = (d, mix) => !!mix && (sameMix(mix, d.recipe, d.pots) || colorGap(mix, d.recipe, d.pots) <= TOL);

/** The colour of a mix (0–255 channels): paint absorbs, so mix as a weighted geometric mean. */
export function mixRGB(mix, pots) {
  const total = pots.reduce((s, p) => s + (mix[p] || 0), 0);
  if (!total) return null;
  return [0, 1, 2].map((k) => 255 * Math.exp(pots.reduce((s, p) => s + ((mix[p] || 0) / total) * Math.log(PIGMENTS[p][k]), 0)));
}
export function mixColor(mix, pots) {
  const c = mixRGB(mix, pots);
  return c && `rgb(${c.map((v) => Math.round(v)).join(', ')})`;
}
/** How different two mixes look (distance between their colours). */
export function colorGap(a, b, pots) {
  const ca = mixRGB(a, pots);
  const cb = mixRGB(b, pots);
  return ca && cb ? Math.hypot(ca[0] - cb[0], ca[1] - cb[1], ca[2] - cb[2]) : Infinity;
}

export default {
  id: 'paint',
  name: 'The paint shop',
  realtime: true,
  flavor: [
    { en: ['The Sign Painter\'s Cellar', 'Pots of paint on a shelf, brushes in a jar, and a bare wooden sign. The lamp has blown.'],
      fr: ['La Cave du peintre d\'enseignes', 'Des pots de peinture sur une étagère, des pinceaux dans un bocal et une enseigne nue. L\'ampoule a grillé.'] },
    { en: ['The Artist\'s Studio', 'An easel, a palette crusted with colours, and a note: "Match the sample, please".'],
      fr: ['L\'Atelier de l\'artiste', 'Un chevalet, une palette croûtée de couleurs, et un mot : « Reproduire l\'échantillon, svp ».'] },
    { en: ['The Puppet Workshop', 'Half-painted puppets hang from the ceiling. One is waiting for the colour of its coat.'],
      fr: ['L\'Atelier des marionnettes', 'Des marionnettes à moitié peintes pendent du plafond. L\'une attend la couleur de son manteau.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Recipe: ${d.pots.filter((p) => d.recipe[p]).map((p) => `${d.recipe[p]} ${p}`).join(', ')}`,
  check,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    const L = tr(T);
    const names = tr(NAMES);
    let mix = Object.fromEntries(d.pots.map((p) => [p, 0]));
    let done = false;
    const count = h('p', { class: 'pt-count' });
    const list = h('p', { class: 'small center pt-list' });
    const bowl = h('div', { class: 'pt-bowl dark' });
    const paint = () => {
      const n = d.pots.reduce((s, p) => s + mix[p], 0);
      count.textContent = L.drops(n);
      list.textContent = d.pots.filter((p) => mix[p]).map((p) => `${mix[p]} × ${names[p]}`).join(' · ');
      bowl.style.setProperty('--fill', `${Math.min(1, n / 8) * 70 + 10}%`);
      sendTo(ctx, { mix });
    };
    const pots = d.pots.map((p) => h('button', { class: 'btn pt-pot', onclick: () => {
      audio.unlock();
      if (done) return;
      mix = { ...mix, [p]: mix[p] + 1 };
      audio.click();
      paint();
    } }, h('span', { class: 'pt-jar' }, '🖌️'), names[p]));
    const empty = h('button', { class: 'btn', onclick: () => { if (done) return; mix = Object.fromEntries(d.pots.map((p) => [p, 0])); paint(); } }, L.empty);
    const go = h('button', { class: 'btn primary', onclick: () => {
      audio.unlock();
      if (done || !d.pots.some((p) => mix[p])) return;
      if (check(d, mix)) {
        done = true;
        audio.success();
        bowl.classList.remove('dark');
        bowl.style.setProperty('--paint', mixColor(mix, d.pots));
        ctx.toast(L.done);
        sendTo(ctx, { mix, done: true });
        setTimeout(() => ctx.solve(), 1200);
        return;
      }
      audio.fail();
      ctx.mistake();
      ctx.toast(L.wrong);
      cooldown(go, 3);
    } }, L.paint);
    listen(ctx, (m) => { if (m.sync) sendTo(ctx, { mix, done }); });
    const offline = needsLink(ctx, () => sendTo(ctx, { mix, done }));
    paint();
    return h('div', { class: 'puzzle paint' }, offline, bowl, count, list,
      h('div', { class: 'pt-pots' }, pots), h('div', { class: 'row' }, empty, go),
      note(h('p', { class: 'small' }, L.solverNote)));
  },

  renderGuide(d, ctx) {
    const L = tr(T);
    const names = tr(NAMES);
    const now = h('div', { class: 'pt-swatch' }, h('span', {}, L.nothing));
    const show = (mix) => {
      const c = mixColor(mix, d.pots);
      now.style.background = c || '';
      now.classList.toggle('none', !c);
      now.firstChild.textContent = c ? '' : L.nothing;
    };
    listen(ctx, (m) => { if (m.mix) show(m.mix); });
    setTimeout(() => sendTo(ctx, { sync: 1 }), 0);
    const offline = needsLink(ctx, () => sendTo(ctx, { sync: 1 }));
    return h('div', { class: 'puzzle paint' }, offline,
      h('div', { class: 'pt-compare' },
        h('div', {}, h('div', { class: 'small' }, L.target), h('div', { class: 'pt-swatch', style: { background: mixColor(d.recipe, d.pots) } })),
        h('div', {}, h('div', { class: 'small' }, L.bowl), now)),
      h('div', { class: 'pt-legend' }, h('span', { class: 'small' }, L.pots),
        d.pots.map((p) => h('span', { class: 'pt-chip' }, h('i', { style: { background: `rgb(${PIGMENTS[p].map((v) => Math.round(v * 255)).join(',')})` } }), names[p]))),
      note(h('p', { class: 'small' }, L.guideNote)));
  },
};
