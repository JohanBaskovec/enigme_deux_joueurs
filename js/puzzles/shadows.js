// Shadow theatre: the guide sees only black silhouettes on a wall; the solver
// has a shelf of colorful objects and must pick the ones casting them. Harder
// rooms add look-alike objects, and finally mirror the shadows.
import { h, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';

// Families of objects whose silhouettes are related but still distinct.
const FAMILIES = [
  ['🍎', '🍐', '🍋', '🍒', '🍇', '🍓', '🍌', '🍍', '🥕', '🍄'],
  ['🐈', '🐕', '🐇', '🦔', '🐢', '🐌', '🦆', '🐓', '🦉', '🐘', '🐟', '🦋'],
  ['☕', '🔑', '✂️', '🔨', '⏰', '💡', '🎩', '☂️', '🎸', '✏️', '⚓', '🔔'],
];
const ALL = FAMILIES.flat();

const T = {
  en: {
    solver: (k) => `Your partner sees ${k} shadows on their wall. Listen to their descriptions and pick the ${k} objects from your shelf that cast them.`,
    guide: (mirror) => `Shadows dance on your wall. Describe their shapes so your partner can find the objects that cast them.${mirror ? ' The lamp is behind the objects: every shadow is mirrored, left to right.' : ''}`,
    tap: 'Tap objects to put them in front of the lamp.',
    go: 'Light the lamp',
    count: (k) => `There are ${k} shadows to match.`,
    wrong: 'The shadows on the wall don\'t match. Not quite.',
    wall: 'The wall',
    note: 'Shapes only: shadows have no colors.',
  },
  fr: {
    solver: (k) => `Ton partenaire voit ${k} ombres sur son mur. Écoute ses descriptions et choisis sur ton étagère les ${k} objets qui les projettent.`,
    guide: (mirror) => `Des ombres dansent sur ton mur. Décris leurs formes pour que ton partenaire trouve les objets qui les projettent.${mirror ? ' La lampe est derrière les objets : chaque ombre est inversée, de gauche à droite.' : ''}`,
    tap: 'Touche les objets pour les placer devant la lampe.',
    go: 'Allumer la lampe',
    count: (k) => `Il y a ${k} ombres à retrouver.`,
    wrong: 'Les ombres sur le mur ne correspondent pas. Pas tout à fait.',
    wall: 'Le mur',
    note: 'Seulement des formes : les ombres n\'ont pas de couleur.',
  },
};

function generate(rng, level) {
  const shelfSize = [8, 10, 12][level];
  const count = [2, 3, 4][level];
  const targets = rng.sample(ALL, count);
  let decoys;
  if (level === 0) {
    decoys = rng.sample(ALL.filter((e) => !targets.includes(e)), shelfSize - count);
  } else {
    // Look-alikes: decoys mostly come from the targets' own families.
    const near = FAMILIES.filter((f) => f.some((e) => targets.includes(e))).flat().filter((e) => !targets.includes(e));
    const nearPick = rng.sample(near, Math.min(near.length, shelfSize - count - (level === 1 ? 2 : 0)));
    const rest = rng.sample(ALL.filter((e) => !targets.includes(e) && !nearPick.includes(e)), shelfSize - count - nearPick.length);
    decoys = [...nearPick, ...rest];
  }
  const shelf = rng.shuffle([...targets, ...decoys]);
  return {
    shelf,
    targets: targets.map((e) => shelf.indexOf(e)).sort((a, b) => a - b),
    wall: rng.shuffle(targets.map((e) => shelf.indexOf(e))),
    mirror: level === 2,
  };
}

const answer = (d) => d.targets;
const check = (d, sel) => sel.length === d.targets.length && [...sel].sort((a, b) => a - b).every((v, i) => v === d.targets[i]);

export default {
  id: 'shadows',
  name: 'Shadow theatre',
  flavor: [
    { en: ['The Puppet Theatre', 'A tiny stage, a lamp, and a shelf of odds and ends. The curtain won\'t rise yet.'],
      fr: ['Le Théâtre d\'ombres', 'Une petite scène, une lampe et une étagère de bric-à-brac. Le rideau refuse de se lever.'] },
    { en: ['The Lantern Room', 'Paper lanterns cast strange shapes across the walls.'],
      fr: ['La Salle des lanternes', 'Des lanternes en papier projettent d\'étranges formes sur les murs.'] },
    { en: ['The Attic Window', 'Moonlight through the attic window throws long shadows on the floorboards.'],
      fr: ['La Lucarne du grenier', 'Le clair de lune passe par la lucarne et dessine de longues ombres sur le plancher.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Pick ${d.targets.map((i) => d.shelf[i]).join(' ')}`,
  check,
  solverHint: (d) => tr(T).solver(d.targets.length),
  guideHint: (d) => tr(T).guide(d.mirror),

  renderSolver(d, ctx) {
    const L = tr(T);
    const selected = new Set();
    const items = d.shelf.map((e, i) => {
      const b = h('button', { class: 'shadow-item' }, e);
      b.addEventListener('click', () => {
        audio.unlock();
        audio.click();
        if (selected.has(i)) selected.delete(i);
        else selected.add(i);
        b.classList.toggle('on', selected.has(i));
      });
      return b;
    });
    const shelf = h('div', { class: 'shadow-shelf' }, items);
    const go = h('button', {
      class: 'btn primary',
      onclick: () => {
        if (check(d, [...selected])) {
          ctx.solve();
          return;
        }
        audio.fail();
        shake(shelf);
        ctx.toast(selected.size !== d.targets.length ? L.count(d.targets.length) : L.wrong);
        cooldown(go, 2);
      },
    }, L.go);
    return h('div', { class: 'puzzle shadows' }, shelf, h('p', { class: 'small center' }, L.tap), go);
  },

  renderGuide(d) {
    const L = tr(T);
    return note(
      h('h3', {}, L.wall),
      h('div', { class: 'shadow-wall' }, d.wall.map((i) => h('span', { class: `shadow${d.mirror ? ' mirror' : ''}` }, d.shelf[i]))),
      h('p', { class: 'small' }, L.note),
    );
  },
};

