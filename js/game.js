// Turns a room code into a whole house: the same code always gives the same
// rooms, puzzles and roles on both phones.
import { RNG, hashString } from './rng.js';
import { PUZZLES, PUZZLE_LIST } from './puzzles/index.js';

// Bump when generation changes: the lobby fingerprint then differs, so two
// phones running different versions notice right away.
export const VERSION = '8';

export const LENGTHS = [5, 8, 12];

// Minutes allowed per room (0 = no limit): none, relaxed, standard, tight.
export const TIME_PER_ROOM = [0, 6, 4, 3];

export const ROLES = {
  moon: { key: 'roleMoon', icon: '🌙' },
  sun: { key: 'roleSun', icon: '☀️' },
};

// The code word also sets the house's language (only the grid cipher's
// secret word depends on it), so both phones always agree on the content
// even if each shows the interface in a different language.
export const CODE_WORDS_EN = [
  'FERN', 'MOSS', 'OWL', 'PEAR', 'PLUM', 'KITE', 'MINT', 'OAK', 'FOX', 'BEE', 'LARK', 'RAIN', 'SNOW', 'STAR',
  'MOON', 'LAMP', 'BELL', 'DOVE', 'FROG', 'WREN', 'SAGE', 'REED', 'TIDE', 'WAVE', 'LEAF', 'ROSE', 'CORN', 'HARE',
  'DEER', 'SEAL', 'CLAY', 'SILK', 'TEA', 'FIG', 'ELM', 'IVY',
];
export const CODE_WORDS_FR = [
  'LUNE', 'CHAT', 'LOUP', 'POMME', 'MIEL', 'NUIT', 'PLUIE', 'NEIGE', 'BOIS', 'CERF', 'OURS', 'PAON', 'SOLEIL',
  'CIEL', 'VENT', 'MER', 'LAC', 'PAIN', 'SEL', 'FIGUE', 'PRUNE', 'POIRE', 'SAUGE', 'LIERRE', 'RENARD', 'HIBOU',
  'ABEILLE', 'GRIVE', 'PHARE', 'BULLE', 'PLUME', 'FLEUR', 'NUAGE', 'PERLE', 'SOURIS', 'CANARD',
];
export const CODE_WORDS = { en: CODE_WORDS_EN, fr: CODE_WORDS_FR };

const SIGN_SHAPES = ['star', 'moon', 'heart', 'diamond', 'circle', 'triangle', 'square', 'cross'];
const SIGN_COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'];
export const SIGNS = SIGN_SHAPES.flatMap((shape) => SIGN_COLORS.map((color) => ({ shape, color })));

const stripAccents = (str) => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** "fern 527" / "Fern-527" → "FERN-527", or null if it isn't a valid code. */
export function normalizeCode(raw) {
  const m = stripAccents(String(raw || '')).toUpperCase().replace(/[^A-Z0-9]/g, '').match(/^([A-Z]+)(\d{3})$/);
  if (!m || !(CODE_WORDS_EN.includes(m[1]) || CODE_WORDS_FR.includes(m[1]))) return null;
  return `${m[1]}-${m[2]}`;
}

/** The language of the house's content, from its code word. */
export function codeLang(code) {
  return CODE_WORDS_FR.includes(code.split('-')[0]) ? 'fr' : 'en';
}

// Mistakes allowed for the whole house, shared by both players (null = unlimited).
export const LIVES = [null, 0, 1, 2, 3, 4, 5];

// The house size, the time limit and the mistakes allowed are hidden in the
// code's number (number mod 84 = livesIndex * 12 + timeIndex * 3 + lengthIndex),
// so both phones always agree.
const SETTINGS = LENGTHS.length * TIME_PER_ROOM.length * LIVES.length;
const settingsIndex = (code) => Number(code.slice(-3)) % SETTINGS;

export function codeLength(code) {
  return LENGTHS[settingsIndex(code) % LENGTHS.length];
}

export function codeTimeIndex(code) {
  return Math.floor(settingsIndex(code) / LENGTHS.length) % TIME_PER_ROOM.length;
}

export function codeLivesIndex(code) {
  return Math.floor(settingsIndex(code) / (LENGTHS.length * TIME_PER_ROOM.length));
}

/** Mistakes allowed for the whole house (null = unlimited). */
export function codeLives(code) {
  return LIVES[codeLivesIndex(code)];
}

/** Total time allowed for the house, in minutes (0 = no limit). */
export function codeMinutes(code) {
  return TIME_PER_ROOM[codeTimeIndex(code)] * codeLength(code);
}

export function randomCode(lengthIndex, timeIndex = 0, houseLang = 'en', rand = Math.random, livesIndex = 0) {
  const words = CODE_WORDS[houseLang] || CODE_WORDS_EN;
  const word = words[Math.floor(rand() * words.length)];
  const want = (livesIndex * TIME_PER_ROOM.length + timeIndex) * LENGTHS.length + lengthIndex;
  let num;
  do num = 100 + Math.floor(rand() * 900);
  while (num % SETTINGS !== want);
  return `${word}-${num}`;
}

/**
 * The whole house for a code. Connected games (phones linked over the local
 * network) also get the real-time puzzles, and a different house.
 */
export function buildGame(code, { linked = false } = {}) {
  const seed = `echo:${VERSION}:${code}${linked ? ':link' : ''}`;
  const rng = new RNG(seed);
  // Connected houses get the real-time rooms, which take the place of the
  // offline puzzle they improve on (`replaces`).
  const replaced = new Set(linked ? PUZZLE_LIST.filter((p) => p.realtime && p.replaces).map((p) => p.replaces) : []);
  const types = PUZZLE_LIST.filter((p) => (linked ? !replaced.has(p.id) : !p.realtime)).map((p) => p.id);
  const length = codeLength(code);
  const houseLang = codeLang(code);

  // Shuffle-bag of puzzle types: every type once before any repeats, and
  // never the same type twice in a row.
  const order = [];
  let bag = [];
  while (order.length < length) {
    if (!bag.length) bag = rng.shuffle(types);
    const i = bag[0] === order[order.length - 1] && bag.length > 1 ? 1 : 0;
    order.push(bag.splice(i, 1)[0]);
  }

  let solver = rng.pick(['moon', 'sun']);
  const rooms = order.map((type, idx) => {
    const P = PUZZLES[type];
    const level = Math.min(2, Math.floor((idx * 3) / length));
    const rr = new RNG(`${seed}:room${idx}`);
    const data = P.generate(rr, level, houseLang);
    const flavor = rr.int(0, P.flavor.length - 1); // index: text is picked at render time
    // Four door signs with four different shapes, so they're easy to tell apart.
    const signs = rr.sample(SIGN_SHAPES, 4).map((shape) => ({ shape, color: rr.pick(SIGN_COLORS) }));
    const room = { idx, type, level, data, solver, flavor, door: signs[0], doorChoices: rr.shuffle(signs) };
    solver = solver === 'moon' ? 'sun' : 'moon';
    return room;
  });

  const fp = hashString(VERSION + JSON.stringify(rooms.map((r) => [r.type, r.data, r.solver, r.door])));
  const fingerprint = [0, 1, 2].map((i) => SIGNS[((fp >>> (i * 10)) & 1023) % SIGNS.length]);
  return { code, linked, length, houseLang, minutes: codeMinutes(code), lives: codeLives(code), rooms, fingerprint };
}
