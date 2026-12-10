// The dawn chorus: birds sing in the garden. Only the solver's phone plays
// their songs; the guide has the field guide, which shows each bird's song as
// a drawing (a sonogram: pitch going up, time going right). The solver
// describes what they hear, the guide finds the bird, and the solver writes
// the names in the logbook.
import { h, s, shake, cap } from '../ui.js';
import { note, cooldown } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { range } from '../rng.js';

// Song syllables: a rising whistle, a falling one, a high or a low steady
// note, a trill (a fast warble) and a short chip.
export const SYLLABLES = ['up', 'down', 'hi', 'lo', 'trill', 'chip'];
const LEN = { up: 0.32, down: 0.32, hi: 0.3, lo: 0.3, trill: 0.5, chip: 0.07 };
const GAP = 0.13;
const LOW = 1400;
const HIGH = 2900;

const NAMES = {
  en: ['Silver wren', 'Dusk thrush', 'Moss finch', 'Copper lark', 'Mist warbler', 'Pine tit', 'Ember robin', 'Reed piper', 'Plum sparrow', 'Frost linnet', 'Willow chat', 'Hazel bunting'],
  fr: ['Troglodyte argenté', 'Grive du soir', 'Pinson des mousses', 'Alouette cuivrée', 'Fauvette des brumes', 'Mésange des pins', 'Rougegorge braise', 'Pipit des roseaux', 'Moineau prune', 'Linotte givrée', 'Traquet des saules', 'Bruant noisette'],
};
const COLORS = ['#9fb3c8', '#6b5b95', '#7fa36b', '#c27c4a', '#a8c6d8', '#5a7d5a', '#e0703f', '#c9b27c', '#8e5a8a', '#b9d4e6', '#7c9a6e', '#a07a50'];
const PLACES = {
  en: ['in the oak', 'on the roof', 'in the hedge', 'by the pond'],
  fr: ['dans le chêne', 'sur le toit', 'dans la haie', 'près de la mare'],
};

const T = {
  en: {
    solver: (n) => `${n} birds are singing in the garden, but only you can hear them. Your partner has the field guide. Describe each song (high or low, going up or down, trills, chips…) and write down who is singing.`,
    guide: (n) => `Your partner hears ${n} birds singing in the garden. Your field guide draws each bird's song: pitch goes up, time goes right. Listen to their descriptions and find the singers.`,
    listen: 'Listen',
    who: 'Who is it?',
    pick: '—',
    log: 'Write it in the logbook',
    wrong: (k, n) => `Not quite: ${k} of ${n} right.`,
    sound: 'Turn the sound up (on an iPhone, turn silent mode off too): only your phone plays the songs.',
    guideTitle: 'Field guide',
    legend: 'High ↑  ·  time →',
    keyUp: 'rising whistle', keyDown: 'falling whistle', keyHi: 'high note', keyLo: 'low note', keyTrill: 'trill', keyChip: 'chip',
  },
  fr: {
    solver: (n) => `${n} oiseaux chantent dans le jardin, mais toi seul les entends. Ton partenaire a le guide des oiseaux. Décris chaque chant (aigu ou grave, qui monte ou qui descend, trilles, petits cris…) et note qui chante.`,
    guide: (n) => `Ton partenaire entend ${n} oiseaux chanter dans le jardin. Ton guide dessine le chant de chaque oiseau : plus c'est haut, plus c'est aigu, et le temps va vers la droite. Écoute ses descriptions et trouve les chanteurs.`,
    listen: 'Écouter',
    who: 'Qui est-ce ?',
    pick: '—',
    log: 'Noter dans le carnet',
    wrong: (k, n) => `Pas tout à fait : ${k} sur ${n} justes.`,
    sound: 'Monte le son (sur iPhone, désactive aussi le mode silencieux) : seul ton téléphone joue les chants.',
    guideTitle: 'Guide des oiseaux',
    legend: 'Aigu ↑  ·  temps →',
    keyUp: 'sifflement qui monte', keyDown: 'sifflement qui descend', keyHi: 'note aiguë', keyLo: 'note grave', keyTrill: 'trille', keyChip: 'petit cri',
  },
};

const LEVELS = [{ birds: 5, singers: 2 }, { birds: 7, singers: 3 }, { birds: 9, singers: 4 }];

/** Songs are told apart by length, or else by at least two syllables. */
export function distinct(a, b) {
  if (a.length !== b.length) return true;
  return a.filter((x, i) => x !== b[i]).length >= 2;
}

function song(rng) {
  const n = rng.int(3, 5);
  const out = [];
  while (out.length < n) {
    const x = rng.pick(SYLLABLES);
    if (x === out[out.length - 1] && x !== 'chip') continue; // two equal whistles in a row blur together
    out.push(x);
  }
  return out;
}

function generate(rng, level) {
  const cfg = LEVELS[level];
  const names = rng.sample(range(NAMES.en.length), cfg.birds);
  const songs = [];
  while (songs.length < cfg.birds) {
    const sg = song(rng);
    if (songs.every((o) => distinct(o, sg))) songs.push(sg);
  }
  const singers = rng.sample(range(cfg.birds), cfg.singers);
  return { names, songs, singers };
}

const answer = (d) => [...d.singers];
const check = (d, picks) => picks.length === d.singers.length && d.singers.every((b, i) => picks[i] === b);

function play(sg) {
  audio.unlock();
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  // The birds get their own audio context, made on the first tap.
  const a = play.ac || (play.ac = new AC());
  if (a.state === 'suspended') a.resume();
  let t = a.currentTime + 0.05;
  for (const x of sg) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = 'sine';
    const dur = LEN[x];
    const f = o.frequency;
    if (x === 'up') { f.setValueAtTime(LOW, t); f.exponentialRampToValueAtTime(HIGH, t + dur); }
    else if (x === 'down') { f.setValueAtTime(HIGH, t); f.exponentialRampToValueAtTime(LOW, t + dur); }
    else if (x === 'hi') f.setValueAtTime(HIGH, t);
    else if (x === 'lo') f.setValueAtTime(LOW, t);
    else if (x === 'chip') { f.setValueAtTime(HIGH * 1.15, t); f.exponentialRampToValueAtTime(HIGH * 0.8, t + dur); }
    else {
      f.setValueAtTime((LOW + HIGH) / 2, t);
      const lfo = a.createOscillator();
      const depth = a.createGain();
      lfo.frequency.value = 24;
      depth.gain.value = 380;
      lfo.connect(depth).connect(f);
      lfo.start(t);
      lfo.stop(t + dur + 0.02);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + Math.min(0.02, dur / 3));
    g.gain.setValueAtTime(0.22, t + dur * 0.75);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
    t += dur + GAP;
  }
  return t - a.currentTime;
}

/** The song drawn as a sonogram. */
export function sonogram(sg, span = 3.1) {
  // Every song is drawn to the same time scale, so lengths can be compared.
  const k = 100 / span;
  const Y = { hi: 6, lo: 24, mid: 15 };
  let x0 = 0;
  const marks = sg.map((x) => {
    const w = LEN[x] * k;
    let el;
    if (x === 'up') el = s('path', { d: `M${x0} ${Y.lo} L${x0 + w} ${Y.hi}` });
    else if (x === 'down') el = s('path', { d: `M${x0} ${Y.hi} L${x0 + w} ${Y.lo}` });
    else if (x === 'hi' || x === 'lo') el = s('path', { d: `M${x0} ${Y[x]} L${x0 + w} ${Y[x]}` });
    else if (x === 'chip') el = s('path', { d: `M${x0} ${Y.hi - 2} L${x0 + 1.6} ${Y.hi + 2}` });
    else {
      const n = 7;
      let p = `M${x0} ${Y.mid}`;
      for (let i = 1; i <= n; i++) p += ` L${(x0 + (w * i) / n).toFixed(2)} ${Y.mid + (i % 2 ? -4 : 4)}`;
      el = s('path', { d: p });
    }
    x0 += w + GAP * k;
    return el;
  });
  return s('svg', { viewBox: '-3 0 106 30', class: 'bd-sono' },
    s('line', { x1: -2, y1: 29, x2: 104, y2: 29, class: 'bd-axis' }),
    s('line', { x1: -2, y1: 1, x2: -2, y2: 29, class: 'bd-axis' }),
    s('g', { class: 'bd-marks' }, marks));
}

export default {
  id: 'birds',
  name: 'The dawn chorus',
  flavor: [
    { en: ['The Garden Room', 'The French windows are open. Outside, the garden is waking up, and it is very noisy.'],
      fr: ['Le Jardin d\'hiver', 'Les portes-fenêtres sont ouvertes. Dehors, le jardin se réveille, et il est très bavard.'] },
    { en: ['The Birdwatcher\'s Hide', 'A wooden hut with a narrow window, a pair of binoculars and a logbook full of names.'],
      fr: ['L\'Affût de l\'ornithologue', 'Une cabane en bois avec une fente pour regarder, une paire de jumelles et un carnet plein de noms.'] },
    { en: ['The Aviary', 'Empty cages with their doors open. The birds are all out in the trees, singing.'],
      fr: ['La Volière', 'Des cages vides aux portes ouvertes. Les oiseaux sont tous dehors, dans les arbres, à chanter.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Singers: ${d.singers.map((b) => NAMES.en[d.names[b]]).join(', ')}`,
  check,
  solverHint: (d) => tr(T).solver(d.singers.length),
  guideHint: (d) => tr(T).guide(d.singers.length),

  renderSolver(d, ctx) {
    const L = tr(T);
    const names = tr(NAMES);
    const places = tr(PLACES);
    // The logbook lists the names in alphabetical order, not the guide's order.
    const order = range(d.names.length).sort((a, b) => names[d.names[a]].localeCompare(names[d.names[b]]));
    const selects = d.singers.map(() => h('select', { class: 'bd-select' },
      h('option', { value: '' }, L.pick), order.map((b) => h('option', { value: String(b) }, names[d.names[b]]))));
    const rows = d.singers.map((b, i) => {
      const btn = h('button', { class: 'btn bd-play', onclick: () => {
        const secs = play(d.songs[b]) || 1;
        btn.classList.add('singing');
        setTimeout(() => btn.classList.remove('singing'), secs * 1000);
      } }, `🐦 ${L.listen}`);
      return h('div', { class: 'bd-singer' }, h('div', { class: 'bd-place' }, cap(places[i])), btn,
        h('label', { class: 'bd-who' }, h('span', { class: 'small' }, L.who), selects[i]));
    });
    const go = h('button', { class: 'btn primary', onclick: () => {
      audio.unlock();
      const picks = selects.map((el) => (el.value === '' ? -1 : Number(el.value)));
      if (picks.some((p) => p < 0)) {
        selects.forEach((el) => { if (el.value === '') shake(el); });
        return;
      }
      if (check(d, picks)) {
        ctx.solve();
        return;
      }
      audio.fail();
      ctx.mistake();
      ctx.toast(L.wrong(picks.filter((p, i) => p === d.singers[i]).length, d.singers.length));
      cooldown(go, 3);
    } }, L.log);
    return h('div', { class: 'puzzle birds' }, h('p', { class: 'small center' }, `🔊 ${L.sound}`), rows, go);
  },

  renderGuide(d) {
    const L = tr(T);
    const names = tr(NAMES);
    const key = [['up', L.keyUp], ['down', L.keyDown], ['hi', L.keyHi], ['lo', L.keyLo], ['trill', L.keyTrill], ['chip', L.keyChip]];
    return h('div', { class: 'puzzle birds' },
      note(h('h3', {}, L.guideTitle),
        h('div', { class: 'bd-guide' }, d.names.map((n, b) => h('div', { class: 'bd-entry' },
          h('div', { class: 'bd-name' }, h('span', { class: 'bd-dot', style: { background: COLORS[n] } }), names[n]),
          sonogram(d.songs[b])))),
        h('p', { class: 'small' }, L.legend),
        h('div', { class: 'bd-key' }, key.map(([x, label]) => h('span', {}, sonogram([x], 0.6), label)))));
  },
};
