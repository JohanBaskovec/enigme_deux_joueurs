// Treasure map: the solver holds the map (landmarks, which side is the Sea,
// the Mountains…); the guide holds walking directions. Neither can find the
// spot alone.
import { h, shake } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import * as audio from '../audio.js';

const SIDES = [
  { name: 'the Mountains', icon: '⛰️' },
  { name: 'the Sea', icon: '🌊' },
  { name: 'the Forest', icon: '🌲' },
  { name: 'the Desert', icon: '🏜️' },
];
const LANDMARKS = [
  { name: 'Old Oak', icon: '🌳' },
  { name: 'Cottage', icon: '🏠' },
  { name: 'Fountain', icon: '⛲' },
  { name: 'Tent', icon: '⛺' },
  { name: 'Sunflower', icon: '🌻' },
  { name: 'Statue', icon: '🗿' },
  { name: 'Mushroom', icon: '🍄' },
  { name: 'Anchor', icon: '⚓' },
];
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

const sideName = (d, dir) => SIDES[d.sides[dir]].name;
const sideLabel = (d, dir) => `${SIDES[d.sides[dir]].icon} ${SIDES[d.sides[dir]].name.replace('the ', '')}`;

export default {
  id: 'treasure',
  name: 'Treasure map',
  flavor: [
    { room: 'The Map Room', text: 'A big table map of the island, and a tiny shovel. The key is buried somewhere.' },
    { room: 'The Sandbox Garden', text: 'A miniature landscape in sand, with little wooden landmarks.' },
    { room: 'The Captain\'s Cabin', text: 'An old sea chart on the wall. Someone marked nothing with an X. Typical.' },
  ],
  generate,
  answer,
  check,
  solverHint: () => 'You have the map. Your partner has directions that mention landmarks and the edges of the map. Follow them square by square, tap the spot and dig.',
  guideHint: () => 'You have the old directions. Your partner has the map. Read the directions to them; one step is one square.',

  renderSolver(d, ctx) {
    let sel = null;
    const cells = [];
    const map = h('div', { class: 'tmap', style: { '--n': d.n } });
    for (let y = 0; y < d.n; y++) {
      for (let x = 0; x < d.n; x++) {
        const lm = d.landmarks.find((l) => l.x === x && l.y === y);
        const c = h('button', { class: `tcell${lm ? ' lm' : ''}` }, lm ? LANDMARKS[lm.kind].icon : '');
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
          ctx.toast('Tap a square first.');
          return;
        }
        if (check(d, sel)) {
          ctx.solve();
          return;
        }
        audio.fail();
        shake(map);
        ctx.toast('Just dirt, and a rather surprised worm.');
        cooldown(go, 2);
      },
    }, 'Dig here');
    return h('div', { class: 'puzzle treasure' },
      h('div', { class: 'tframe' },
        h('div', { class: 'tside top' }, sideLabel(d, 0)),
        h('div', { class: 'tside left' }, h('span', {}, sideLabel(d, 3))),
        map,
        h('div', { class: 'tside right' }, h('span', {}, sideLabel(d, 1))),
        h('div', { class: 'tside bottom' }, sideLabel(d, 2))),
      h('div', { class: 'legend' }, d.landmarks.map((l) => h('span', {}, `${LANDMARKS[l.kind].icon} ${LANDMARKS[l.kind].name}`))),
      go);
  },

  renderGuide(d) {
    const lm = LANDMARKS[d.landmarks[d.start].kind];
    return note(
      h('h3', {}, 'Directions'),
      h('ol', { class: 'directions' },
        h('li', {}, `Start at the ${lm.name}.`),
        d.steps.map((st) => h('li', {}, `Walk ${st.count} step${st.count > 1 ? 's' : ''} toward ${sideName(d, st.dir)}.`)),
        h('li', {}, 'Dig right there.')),
    );
  },
};
