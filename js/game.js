// Turns a room code into a whole house: the same code always gives the same
// rooms, puzzles and roles on both phones.
import { RNG, hashString } from './rng.js';
import { PUZZLES, PUZZLE_LIST } from './puzzles/index.js';

// Bump when generation changes: the lobby fingerprint then differs, so two
// phones running different versions notice right away.
export const VERSION = '1';

export const LENGTHS = [5, 8, 12];

export const ROLES = {
  moon: { name: 'Moon', icon: '🌙' },
  sun: { name: 'Sun', icon: '☀️' },
};

export const CODE_WORDS = [
  'FERN', 'MOSS', 'OWL', 'PEAR', 'PLUM', 'KITE', 'MINT', 'OAK', 'FOX', 'BEE', 'LARK', 'RAIN', 'SNOW', 'STAR',
  'MOON', 'LAMP', 'BELL', 'DOVE', 'FROG', 'WREN', 'SAGE', 'REED', 'TIDE', 'WAVE', 'LEAF', 'ROSE', 'CORN', 'HARE',
  'DEER', 'SEAL', 'CLAY', 'SILK', 'TEA', 'FIG', 'ELM', 'IVY',
];

const SIGN_SHAPES = ['star', 'moon', 'heart', 'diamond', 'circle', 'triangle', 'square', 'cross'];
const SIGN_COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'];
export const SIGNS = SIGN_SHAPES.flatMap((shape) => SIGN_COLORS.map((color) => ({ shape, color })));

/** "fern 527" / "Fern-527" → "FERN-527", or null if it isn't a valid code. */
export function normalizeCode(raw) {
  const m = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').match(/^([A-Z]+)(\d{3})$/);
  if (!m || !CODE_WORDS.includes(m[1])) return null;
  return `${m[1]}-${m[2]}`;
}

/** The number of rooms is hidden in the code's number, so it can't mismatch. */
export function codeLength(code) {
  return LENGTHS[Number(code.slice(-3)) % LENGTHS.length];
}

export function randomCode(lengthIndex, rand = Math.random) {
  const word = CODE_WORDS[Math.floor(rand() * CODE_WORDS.length)];
  let num;
  do num = 100 + Math.floor(rand() * 900);
  while (num % LENGTHS.length !== lengthIndex);
  return `${word}-${num}`;
}

export function buildGame(code) {
  const rng = new RNG(`echo:${VERSION}:${code}`);
  const length = codeLength(code);

  // Shuffle-bag of puzzle types: every type once before any repeats, and
  // never the same type twice in a row.
  const order = [];
  let bag = [];
  while (order.length < length) {
    if (!bag.length) bag = rng.shuffle(PUZZLE_LIST.map((p) => p.id));
    const i = bag[0] === order[order.length - 1] && bag.length > 1 ? 1 : 0;
    order.push(bag.splice(i, 1)[0]);
  }

  let solver = rng.pick(['moon', 'sun']);
  const rooms = order.map((type, idx) => {
    const P = PUZZLES[type];
    const level = Math.min(2, Math.floor((idx * 3) / length));
    const rr = new RNG(`echo:${VERSION}:${code}:room${idx}`);
    const data = P.generate(rr, level);
    const flavor = rr.pick(P.flavor);
    // Four door signs with four different shapes, so they're easy to tell apart.
    const signs = rr.sample(SIGN_SHAPES, 4).map((shape) => ({ shape, color: rr.pick(SIGN_COLORS) }));
    const room = { idx, type, level, data, solver, flavor, door: signs[0], doorChoices: rr.shuffle(signs) };
    solver = solver === 'moon' ? 'sun' : 'moon';
    return room;
  });

  const fp = hashString(VERSION + JSON.stringify(rooms.map((r) => [r.type, r.data, r.solver, r.door])));
  const fingerprint = [0, 1, 2].map((i) => SIGNS[((fp >>> (i * 10)) & 1023) % SIGNS.length]);
  return { code, length, rooms, fingerprint };
}
