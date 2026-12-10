// Treasure map: the solver holds the map (landmarks, which side is the Sea,
// the Mountains…); the guide holds walking directions. Neither can find the
// spot alone.
import { h, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';

const SIDE_ICONS = ['⛰️', '🌊', '🌲', '🏜️'];
const LANDMARK_ICONS = ['🌳', '🏠', '⛲', '⛺', '🌻', '🗿', '🍄', '⚓'];

const T = {
  en: {
    // [label, "toward …"]
    sides: [['Mountains', 'the Mountains'], ['Sea', 'the Sea'], ['Forest', 'the Forest'], ['Desert', 'the Desert']],
    // [name, "start at …"]
    landmarks: [['Old Oak', 'the Old Oak'], ['Cottage', 'the Cottage'], ['Fountain', 'the Fountain'], ['Tent', 'the Tent'],
      ['Sunflower', 'the Sunflower'], ['Statue', 'the Statue'], ['Mushroom', 'the Mushroom'], ['Anchor', 'the Anchor']],
    start: (lm) => `Start at ${lm}.`,
    walk: (n, side) => `Walk ${n} step${n > 1 ? 's' : ''} toward ${side}.`,
    dig: 'Dig right there.',
    solver: 'You have the map. Your partner has directions that mention landmarks and the edges of the map. Follow them square by square, tap the spot and dig.',
    guide: 'You have the old directions. Your partner has the map. Read the directions to them; one step is one square.',
    tapFirst: 'Tap a square first.',
    wrong: 'Just dirt, and a rather surprised worm.',
    digBtn: 'Dig here',
    directions: 'Directions',
  },
  fr: {
    sides: [['Montagnes', 'les Montagnes'], ['Mer', 'la Mer'], ['Forêt', 'la Forêt'], ['Désert', 'le Désert']],
    landmarks: [['Vieux chêne', 'du Vieux chêne'], ['Chaumière', 'de la Chaumière'], ['Fontaine', 'de la Fontaine'],
      ['Tente', 'de la Tente'], ['Tournesol', 'du Tournesol'], ['Statue', 'de la Statue'], ['Champignon', 'du Champignon'],
      ['Ancre', 'de l\'Ancre']],
    start: (lm) => `Pars ${lm}.`,
    walk: (n, side) => `Fais ${n} pas vers ${side}.`,
    dig: 'Creuse juste là.',
    solver: 'Tu as la carte. Ton partenaire a des indications qui parlent de repères et des bords de la carte. Suis-les case par case, touche l\'endroit et creuse.',
    guide: 'Tu as les vieilles indications. Ton partenaire a la carte. Lis-lui les indications ; un pas correspond à une case.',
    tapFirst: 'Touche d\'abord une case.',
    wrong: 'Juste de la terre, et un ver de terre très surpris.',
    digBtn: 'Creuser ici',
    directions: 'Indications',
  },
};
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N E S W (map edges top/right/bottom/left)

function generate(rng, level) {
  const n = [6, 7, 8][level];
  const segCount = [2, 3, 4][level];
  for (;;) {
    const sides = rng.shuffle([0, 1, 2, 3]); // sides[dirIndex] = SIDES index
    const kinds = rng.sample([0, 1, 2, 3, 4, 5, 6, 7], [5, 6, 7][level]);
    const cells = rng.sample(Array.from({ length: n * n }, (_, i) => i), kinds.length);
    const landmarks = kinds.map((k, i) => ({ kind: k, x: cells[i] % n, y: Math.floor(cells[i] / n) }));
    const startIdx = rng.int(0, landmarks.length - 1);
    let x = landmarks[startIdx].x;
    let y = landmarks[startIdx].y;
    const steps = [];
    let ok = true;
    for (let k = 0; k < segCount; k++) {
      const prev = steps.length ? steps[steps.length - 1].dir : -1;
      const opts = [0, 1, 2, 3].filter((dir) => {
        if (prev >= 0 && (dir === prev || dir === (prev + 2) % 4)) return false;
        return x + DIRS[dir][0] >= 0 && x + DIRS[dir][0] < n && y + DIRS[dir][1] >= 0 && y + DIRS[dir][1] < n;
      });
      if (!opts.length) {
        ok = false;
        break;
      }
      const dir = rng.pick(opts);
      let max = 0;
      while (max < 4) {
        const nx = x + DIRS[dir][0] * (max + 1);
        const ny = y + DIRS[dir][1] * (max + 1);
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) break;
        max++;
      }
      const count = rng.int(1, max);
      x += DIRS[dir][0] * count;
      y += DIRS[dir][1] * count;
      steps.push({ dir, count });
    }
    if (!ok) continue;
    if (landmarks.some((l) => l.x === x && l.y === y)) continue;
    return { n, sides, landmarks, start: startIdx, steps, target: [x, y] };
  }
}

const answer = (d) => d.target;
const check = (d, cell) => cell[0] === d.target[0] && cell[1] === d.target[1];

const sideName = (d, dir) => tr(T).sides[d.sides[dir]][1];
const sideLabel = (d, dir) => `${SIDE_ICONS[d.sides[dir]]} ${tr(T).sides[d.sides[dir]][0]}`;

export default {
  id: 'treasure',
  name: 'Treasure map',
  flavor: [
    { en: ['The Map Room', 'A big table map of the island, and a tiny shovel. The key is buried somewhere.'],
      fr: ['La Salle des cartes', 'Une grande carte de l\'île sur la table, et une toute petite pelle. La clé est enterrée quelque part.'] },
    { en: ['The Sandbox Garden', 'A miniature landscape in sand, with little wooden landmarks.'],
      fr: ['Le Jardin de sable', 'Un paysage miniature en sable, avec de petits repères en bois.'] },
    { en: ['The Captain\'s Cabin', 'An old sea chart on the wall. Someone marked nothing with an X. Typical.'],
      fr: ['La Cabine du capitaine', 'Une vieille carte marine au mur. Personne n\'a marqué de croix. Évidemment.'] },
  ],
  generate,
  answer,
  check,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,

  renderSolver(d, ctx) {
    let sel = null;
    const cells = [];
    const map = h('div', { class: 'tmap', style: { '--n': d.n } });
    for (let y = 0; y < d.n; y++) {
      for (let x = 0; x < d.n; x++) {
        const lm = d.landmarks.find((l) => l.x === x && l.y === y);
        const c = h('button', { class: `tcell${lm ? ' lm' : ''}` }, lm ? LANDMARK_ICONS[lm.kind] : '');
        c.addEventListener('click', () => {
          audio.unlock();
          audio.click();
          sel = [x, y];
          cells.forEach((o) => o.classList.remove('sel'));
          c.classList.add('sel');
        });
        cells.push(c);
        map.append(c);
      }
    }
    const go = h('button', {
      class: 'btn primary',
      onclick: () => {
        if (!sel) {
          ctx.toast(tr(T).tapFirst);
          return;
        }
        if (check(d, sel)) {
          ctx.solve();
          return;
        }
        audio.fail();
        ctx.mistake();
        shake(map);
        ctx.toast(tr(T).wrong);
        cooldown(go, 2);
      },
    }, tr(T).digBtn);
    return h('div', { class: 'puzzle treasure' },
      h('div', { class: 'tframe' },
        h('div', { class: 'tside top' }, sideLabel(d, 0)),
        h('div', { class: 'tside left' }, h('span', {}, sideLabel(d, 3))),
        map,
        h('div', { class: 'tside right' }, h('span', {}, sideLabel(d, 1))),
        h('div', { class: 'tside bottom' }, sideLabel(d, 2))),
      h('div', { class: 'legend' }, d.landmarks.map((l) => h('span', {}, `${LANDMARK_ICONS[l.kind]} ${tr(T).landmarks[l.kind][0]}`))),
      go);
  },

  renderGuide(d) {
    const L = tr(T);
    return note(
      h('h3', {}, L.directions),
      h('ol', { class: 'directions' },
        h('li', {}, L.start(L.landmarks[d.landmarks[d.start].kind][1])),
        d.steps.map((st) => h('li', {}, L.walk(st.count, sideName(d, st.dir)))),
        h('li', {}, L.dig)),
    );
  },
};
