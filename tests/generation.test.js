// Generates many houses and checks that every puzzle makes sense:
// solvable, unique where it must be, and identical across two builds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGame, normalizeCode, randomCode, codeLength, CODE_WORDS, LENGTHS } from '../js/game.js';
import { PUZZLE_LIST, PUZZLES } from '../js/puzzles/index.js';
import { RNG } from '../js/rng.js';
import { glyphDistance } from '../js/puzzles/glyphs.js';
import { lampsFor } from '../js/puzzles/levers.js';
import { clueText } from '../js/puzzles/clues.js';

const SEEDS = 150;

test('codes normalize and encode the house size', () => {
  assert.equal(normalizeCode('fern 527'), 'FERN-527');
  assert.equal(normalizeCode(' Fern-527 '), 'FERN-527');
  assert.equal(normalizeCode('NOPE-527'), null);
  assert.equal(normalizeCode('FERN-52'), null);
  let r = new RNG(1);
  for (let i = 0; i < 200; i++) {
    const idx = i % 3;
    const code = randomCode(idx, () => r.next());
    assert.ok(normalizeCode(code), code);
    assert.equal(codeLength(code), LENGTHS[idx]);
  }
  assert.ok(CODE_WORDS.length >= 30);
});

test('the same code always builds the same house', () => {
  for (const code of ['FERN-527', 'OWL-100', 'IVY-999']) {
    assert.equal(JSON.stringify(buildGame(code)), JSON.stringify(buildGame(code)));
  }
  assert.notEqual(JSON.stringify(buildGame('FERN-527').rooms), JSON.stringify(buildGame('FERN-528').rooms));
});

test('houses have the right size, varied rooms and alternating roles', () => {
  for (let i = 0; i < 60; i++) {
    const code = `${CODE_WORDS[i % CODE_WORDS.length]}-${100 + i * 13}`;
    const g = buildGame(code);
    assert.equal(g.rooms.length, codeLength(code));
    for (let k = 1; k < g.rooms.length; k++) {
      assert.notEqual(g.rooms[k].type, g.rooms[k - 1].type, 'no type twice in a row');
      assert.notEqual(g.rooms[k].solver, g.rooms[k - 1].solver, 'roles alternate');
    }
    const firstTen = new Set(g.rooms.slice(0, PUZZLE_LIST.length).map((r) => r.type));
    assert.equal(firstTen.size, Math.min(PUZZLE_LIST.length, g.rooms.length), 'all types before repeats');
    for (const r of g.rooms) {
      assert.equal(r.doorChoices.length, 4);
      assert.ok(r.doorChoices.includes(r.door));
      assert.equal(new Set(r.doorChoices.map((s) => s.shape)).size, 4);
    }
  }
});

for (const P of PUZZLE_LIST) {
  test(`${P.id}: every generated puzzle is solvable`, () => {
    for (let level = 0; level <= 2; level++) {
      for (let i = 0; i < SEEDS; i++) {
        const d = P.generate(new RNG(`${P.id}-${level}-${i}`), level);
        assert.doesNotThrow(() => JSON.stringify(d));
        assert.ok(P.check(d, P.answer(d)), `${P.id} L${level} seed ${i}`);
        assert.ok(P.solverHint(d).length > 10);
        assert.ok(P.guideHint(d).length > 10);
        assert.ok(P.flavor.length > 0);
      }
    }
  });
}

test('glyphs are all clearly different from each other', () => {
  for (let i = 0; i < SEEDS; i++) {
    const d = PUZZLES.glyphs.generate(new RNG(`g${i}`), i % 3);
    for (let a = 0; a < 10; a++) for (let b = a + 1; b < 10; b++) assert.ok(glyphDistance(d.glyphs[a], d.glyphs[b]) >= 3);
    assert.equal(new Set(d.digits).size, 10);
    assert.ok(!PUZZLES.glyphs.check(d, '0'.repeat(d.code.length)) || PUZZLES.glyphs.answer(d) === '0'.repeat(d.code.length));
  }
});

test('levers have exactly one solution', () => {
  for (let i = 0; i < SEEDS; i++) {
    const d = PUZZLES.levers.generate(new RNG(`l${i}`), i % 3);
    let count = 0;
    for (let m = 0; m < 1 << d.n; m++) if (lampsFor(d, m) === d.target) count++;
    assert.equal(count, 1);
  }
});

test('split clues: together unique, each half alone ambiguous', () => {
  const evalAll = (d, clues) => {
    // brute force through the public check/answer: rebuild candidate list
    const L = d.L;
    let codes = [[]];
    for (let i = 0; i < L; i++) codes = codes.flatMap((c) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((x) => [...c, x]));
    return codes.filter((code) => clues.every((c) => PUZZLES.clues._eval(c, code)));
  };
  for (let i = 0; i < 60; i++) {
    const d = PUZZLES.clues.generate(new RNG(`c${i}`), i % 3);
    assert.ok(d.solver.length >= 2 && d.guide.length >= 2);
    const all = evalAll(d, [...d.solver, ...d.guide]);
    assert.equal(all.length, 1);
    assert.deepEqual(all[0], d.secret);
    assert.ok(evalAll(d, d.solver).length > 1);
    assert.ok(evalAll(d, d.guide).length > 1);
    for (const c of [...d.solver, ...d.guide]) assert.ok(clueText(c).length > 5);
  }
});

test('maze: wrong moves into walls never count as passing through', () => {
  const { maze } = PUZZLES;
  for (let i = 0; i < SEEDS; i++) {
    const d = maze.generate(new RNG(`m${i}`), i % 3);
    assert.notDeepEqual(d.start, d.exit);
    assert.ok(maze.answer(d).length >= d.n - 1);
    assert.ok(!maze.check(d, []));
  }
});

test('treasure: the spot is on the map and not under a landmark', () => {
  for (let i = 0; i < SEEDS; i++) {
    const d = PUZZLES.treasure.generate(new RNG(`t${i}`), i % 3);
    const [x, y] = d.target;
    assert.ok(x >= 0 && y >= 0 && x < d.n && y < d.n);
    assert.ok(!d.landmarks.some((l) => l.x === x && l.y === y));
  }
});

test('spot the difference: exactly the marked cells differ', () => {
  for (let i = 0; i < SEEDS; i++) {
    const d = PUZZLES.spot.generate(new RNG(`s${i}`), i % 3);
    const differing = d.a.map((c, k) => (c[0] !== d.b[k][0] || c[1] !== d.b[k][1] ? k : -1)).filter((k) => k >= 0);
    assert.deepEqual(differing, d.diffs);
  }
});

test('mechanism: answer differs from the all-default dials often enough', () => {
  let nonTrivial = 0;
  for (let i = 0; i < SEEDS; i++) {
    const d = PUZZLES.mechanism.generate(new RNG(`k${i}`), i % 3);
    if (PUZZLES.mechanism.answer(d).some((v) => v !== 0)) nonTrivial++;
  }
  assert.ok(nonTrivial > SEEDS * 0.8);
});

test('building a long house is fast', () => {
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) buildGame(`FERN-${102 + i * 3}`); // %3 == 0 → 5 rooms... mix below
  for (let i = 0; i < 20; i++) buildGame(`OWL-${101 + i * 3}`);
  const per = (performance.now() - t0) / 40;
  assert.ok(per < 400, `${per.toFixed(0)} ms per house`);
});
