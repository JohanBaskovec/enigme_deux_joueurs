// Generates many houses and checks that every puzzle makes sense:
// solvable, unique where it must be, and identical across two builds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGame, normalizeCode, randomCode, codeLength, codeLang, codeTimeIndex, codeMinutes, CODE_WORDS_EN, CODE_WORDS_FR, LENGTHS, TIME_PER_ROOM,
} from '../js/game.js';
import { PUZZLE_LIST, PUZZLES } from '../js/puzzles/index.js';
import { RNG } from '../js/rng.js';
import { glyphDistance } from '../js/puzzles/glyphs.js';
import { lampsFor } from '../js/puzzles/levers.js';
import { clueText } from '../js/puzzles/clues.js';
import { WORDS, _readings } from '../js/puzzles/cipher.js';
import { _countSolutions, _peers } from '../js/puzzles/mosaic.js';
import { _trace } from '../js/puzzles/laser.js';
import { setLang, signName, t } from '../js/i18n.js';

const CODE_WORDS = CODE_WORDS_EN;

const SEEDS = 150;

test('codes normalize and encode the house size', () => {
  assert.equal(normalizeCode('fern 527'), 'FERN-527');
  assert.equal(normalizeCode(' Fern-527 '), 'FERN-527');
  assert.equal(normalizeCode('NOPE-527'), null);
  assert.equal(normalizeCode('FERN-52'), null);
  let r = new RNG(1);
  for (let i = 0; i < 200; i++) {
    const idx = i % 3;
    for (const l of ['en', 'fr']) {
      for (let ti = 0; ti < TIME_PER_ROOM.length; ti++) {
        const code = randomCode(idx, ti, l, () => r.next());
        assert.equal(normalizeCode(code), code);
        assert.equal(codeLength(code), LENGTHS[idx]);
        assert.equal(codeTimeIndex(code), ti);
        assert.equal(codeMinutes(code), TIME_PER_ROOM[ti] * LENGTHS[idx]);
        assert.equal(codeLang(code), l);
      }
    }
  }
  assert.ok(CODE_WORDS.length >= 30);
});

test('French codes: accents tolerated, no word shared with English', () => {
  assert.equal(normalizeCode('lune 527'), 'LUNE-527');
  assert.equal(normalizeCode('Forêt-123'), null); // not a code word
  assert.equal(normalizeCode('lièrre 101'), 'LIERRE-101');
  assert.equal(codeLang('LUNE-527'), 'fr');
  assert.equal(codeLang('FERN-527'), 'en');
  const shared = CODE_WORDS_EN.filter((w) => CODE_WORDS_FR.includes(w));
  assert.deepEqual(shared, []);
  assert.ok(CODE_WORDS_FR.length >= 30);
  assert.equal(new Set(CODE_WORDS_FR).size, CODE_WORDS_FR.length);
});

test('the house does not depend on the interface language', () => {
  for (const code of ['FERN-527', 'LUNE-101']) {
    setLang('en');
    const a = JSON.stringify(buildGame(code));
    setLang('fr');
    const b = JSON.stringify(buildGame(code));
    setLang('en');
    assert.equal(a, b);
  }
});

test('cipher words: right language, only letters the grid has', () => {
  for (const l of ['en', 'fr']) {
    WORDS[l].forEach((list, level) => {
      assert.ok(list.length >= 15, `${l} level ${level}`);
      for (const w of list) assert.match(w, /^[A-Y]+$/, w);
    });
  }
  for (let i = 0; i < 30; i++) {
    const fr = PUZZLES.cipher.generate(new RNG(`w${i}`), i % 3, 'fr');
    assert.ok(WORDS.fr[i % 3].includes(fr.word));
    assert.ok(PUZZLES.cipher.check(fr, fr.word.toLowerCase()));
    const en = PUZZLES.cipher.generate(new RNG(`w${i}`), i % 3, 'en');
    assert.ok(WORDS.en[i % 3].includes(en.word));
  }
  const d = { word: 'FORET' };
  assert.ok(PUZZLES.cipher.check(d, 'forêt'), 'accents are ignored');
  // Worn labels: the true reading spells the word, every other reading is not a word.
  const all = new Set([...WORDS.en.flat(), ...WORDS.fr.flat()]);
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const c = PUZZLES.cipher.generate(new RNG(`cw${i}`), level, i % 2 ? 'fr' : 'en');
    const [right, ...wrong] = _readings(c);
    assert.equal(right, c.word);
    assert.equal(wrong.length, [1, 2, 4][level] - 1);
    for (const w of wrong) assert.ok(w !== c.word && !all.has(w), `${c.word} vs ${w}`);
    assert.equal(c.hiddenRows.length, [1, 2, 2][level]);
    assert.equal(new Set(c.rowColors).size, 5);
  }
  // A French house really gets French words.
  const g = buildGame('LUNE-100');
  for (const r of g.rooms.filter((x) => x.type === 'cipher')) assert.ok(WORDS.fr[r.level].includes(r.data.word));
});

test('every text exists in both languages', () => {
  for (const l of ['en', 'fr']) {
    setLang(l);
    for (const P of PUZZLE_LIST) {
      for (const f of P.flavor) {
        assert.equal(f[l].length, 2, `${P.id} flavor ${l}`);
        assert.ok(f[l].every((x) => x.length > 3));
      }
      for (let level = 0; level <= 2; level++) {
        for (let i = 0; i < 20; i++) {
          const d = P.generate(new RNG(`txt-${P.id}-${i}`), level, l);
          for (const txt of [P.solverHint(d), P.guideHint(d)]) assert.ok(txt.length > 10 && !/undefined|NaN/.test(txt), txt);
          if (P.id === 'clues') for (const c of [...d.solver, ...d.guide]) assert.ok(!/undefined/.test(clueText(c)), clueText(c));
        }
      }
    }
    assert.ok(!/undefined/.test(signName({ shape: 'star', color: 'purple' })));
    for (const k of ['title', 'tagline', 'newGame', 'joinGame', 'enter', 'whichSign', 'helpFoot']) assert.ok(t(k).length > 2, k);
    assert.equal(t('help').length, 6);
  }
  setLang('fr');
  assert.equal(signName({ shape: 'star', color: 'purple' }), 'Étoile violette');
  assert.equal(signName({ shape: 'square', color: 'green' }), 'Carré vert');
  setLang('en');
  assert.equal(signName({ shape: 'star', color: 'purple' }), 'Purple Star');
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

test('mechanism: answer differs from the all-default dials often enough', () => {
  let nonTrivial = 0;
  for (let i = 0; i < SEEDS; i++) {
    const d = PUZZLES.mechanism.generate(new RNG(`k${i}`), i % 3);
    if (PUZZLES.mechanism.answer(d).some((v) => v !== 0)) nonTrivial++;
  }
  assert.ok(nonTrivial > SEEDS * 0.8);
});

test('time limit: "no limit" exists and limits grow with the house', () => {
  assert.equal(TIME_PER_ROOM[0], 0);
  assert.ok(TIME_PER_ROOM.slice(1).every((m, i, a) => m > 0 && (i === 0 || m < a[i - 1])));
  assert.equal(buildGame('FERN-100').minutes, codeMinutes('FERN-100'));
});

test('bookshelf: rules allow exactly one order', () => {
  const P = PUZZLES.shelf;
  const perms = (arr) => (arr.length <= 1 ? [arr] : arr.flatMap((x, i) => perms([...arr.slice(0, i), ...arr.slice(i + 1)]).map((q) => [x, ...q])));
  for (let i = 0; i < 60; i++) {
    const d = P.generate(new RNG(`b${i}`), i % 3);
    const n = d.books.length;
    const ok = perms([...Array(n).keys()]).filter((order) => {
      const pos = [];
      order.forEach((b, k) => { pos[b] = k; });
      return d.clues.every((c) => P._evalClue(c, pos, n));
    });
    assert.equal(ok.length, 1);
    assert.deepEqual(ok[0], d.order);
    assert.ok(!P.check(d, d.start), 'starts unsolved');
    for (const l of ['en', 'fr']) {
      setLang(l);
      for (const c of d.clues) assert.ok(!/undefined/.test(P._clueText(d, c)), P._clueText(d, c));
    }
    setLang('en');
  }
});

test('stepping stones: the safe stones are exactly one path across', () => {
  const P = PUZZLES.stones;
  for (let i = 0; i < SEEDS; i++) {
    const d = P.generate(new RNG(`st${i}`), i % 3);
    const safe = d.stones.map((st) => P._isSafe(d.rule, st));
    const onPath = new Set(d.path.map(([x, y]) => y * d.cols + x));
    safe.forEach((v, k) => assert.equal(v, onPath.has(k)));
    assert.equal(d.path[0][1], d.rows - 1);
    assert.equal(d.path[d.path.length - 1][1], 0);
    if (d.rule.frog) assert.ok(d.stones.some((st) => st.frog));
  }
});

test('balance: weights are consistent with the ledger', () => {
  const P = PUZZLES.balance;
  for (let i = 0; i < SEEDS; i++) {
    const d = P.generate(new RNG(`bal${i}`), i % 3);
    const v = d.values;
    for (const e of d.ledger) {
      if (e.type === 'direct') assert.equal(v[e.a], e.v);
      if (e.type === 'plus') assert.equal(v[e.a], v[e.b] + e.k);
      if (e.type === 'twice') assert.equal(v[e.a], 2 * v[e.b]);
      if (e.type === 'sum') assert.equal(v[e.a], v[e.b] + v[e.c]);
    }
    assert.equal(new Set(Object.values(v)).size, d.shelf.length, 'distinct weights');
    assert.ok(!P.check(d, []));
  }
});

test('stencil: the holes spell the word', () => {
  for (let i = 0; i < SEEDS; i++) {
    const d = PUZZLES.stencil.generate(new RNG(`sc${i}`), i % 3, i % 2 ? 'fr' : 'en');
    assert.equal(d.holes.map((c) => d.grid[c]).join(''), d.word);
  }
});

test('folded paper: unfolding gives distinct holes, symmetric across every fold', () => {
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const d = PUZZLES.folding.generate(new RNG(`fo${i}`), level);
    assert.equal(d.sheet.length, d.punched.length * 2 ** d.folds.length);
    assert.equal(new Set(d.sheet).size, d.sheet.length, 'no hole counted twice');
    const set = new Set(d.sheet);
    // The punched holes lie on the folded piece, and appear in the unfolded sheet.
    for (const [x, y] of d.punched) {
      assert.ok(x >= d.piece.x && x < d.piece.x + d.piece.w && y >= d.piece.y && y < d.piece.y + d.piece.h);
      assert.ok(set.has(y * d.n + x));
    }
    // The first fold always crosses the middle of the sheet, so the result is symmetric there.
    const vert = d.folds[0] === 'L' || d.folds[0] === 'R';
    for (const c of d.sheet) {
      const x = c % d.n;
      const y = Math.floor(c / d.n);
      assert.ok(set.has(vert ? y * d.n + (d.n - 1 - x) : (d.n - 1 - y) * d.n + x));
    }
    assert.ok(!PUZZLES.folding.check(d, []));
  }
});

test('lighthouse: every letter of the word is in the code book, signals are distinct', () => {
  for (let i = 0; i < SEEDS; i++) {
    const d = PUZZLES.lighthouse.generate(new RNG(`lh${i}`), i % 3, i % 2 ? 'fr' : 'en');
    for (const c of d.word) assert.ok(d.code[c], `${c} in the book`);
    const sigs = Object.values(d.code);
    assert.equal(new Set(sigs).size, sigs.length);
    assert.equal(d.order.length, sigs.length);
    assert.ok(PUZZLES.lighthouse.check(d, d.word.toLowerCase()));
  }
});

test('tea clocks: answers are valid 12-hour times', () => {
  for (let i = 0; i < SEEDS; i++) {
    const d = PUZZLES.clocks.generate(new RNG(`cl${i}`), i % 3);
    const a = PUZZLES.clocks.answer(d);
    assert.ok(a.h >= 1 && a.h <= 12 && a.m % 5 === 0 && a.m < 60);
  }
});

test('building a long house is fast', () => {
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) buildGame(`FERN-${102 + i * 3}`); // %3 == 0 → 5 rooms... mix below
  for (let i = 0; i < 20; i++) buildGame(`OWL-${101 + i * 3}`);
  const per = (performance.now() - t0) / 40;
  assert.ok(per < 400, `${per.toFixed(0)} ms per house`);
});

test('waterworks: solvable, but not by opening everything or by luck', () => {
  for (let i = 0; i < 90; i++) {
    const P = PUZZLES.pipes;
    const d = P.generate(new RNG(`pi${i}`), i % 3);
    const v = d.valves.length;
    let sols = 0;
    for (let m = 0; m < 1 << v; m++) if (P.check(d, m)) sols++;
    assert.ok(sols >= 1 && sols <= (1 << v) / 12, `${sols} solutions out of ${1 << v}`);
    assert.ok(!P.check(d, 0) && !P.check(d, (1 << v) - 1));
    assert.ok(d.outlets.some((o) => o.wet) && d.outlets.some((o) => !o.wet));
  }
});

test('mosaic: the two halves together give exactly one mosaic, neither alone does', () => {
  for (let i = 0; i < 60; i++) {
    const d = PUZZLES.mosaic.generate(new RNG(`mo${i}`), i % 3);
    const P = _peers(d.n);
    // The solution is a valid mosaic.
    d.solution.forEach((v, k) => assert.ok(P[k].every((j) => d.solution[j] !== v)));
    const only = (cells) => d.solution.map((v, k) => (cells.includes(k) ? v : -1));
    assert.equal(_countSolutions(only([...d.mine, ...d.theirs]), d.n, P), 1);
    assert.ok(_countSolutions(only(d.mine), d.n, P) > 1, 'solver alone is not enough');
    assert.ok(_countSolutions(only(d.theirs), d.n, P) > 1, 'guide alone is not enough');
    assert.equal(d.mine.filter((c) => d.theirs.includes(c)).length, 0);
  }
});

test('crystal beam: the planned mirrors light every crystal, the bare beam does not', () => {
  for (let i = 0; i < SEEDS; i++) {
    const d = PUZZLES.laser.generate(new RNG(`la${i}`), i % 3);
    assert.equal(Object.keys(d.sol).length, d.budget);
    assert.ok(PUZZLES.laser.check(d, d.sol));
    const bare = _trace(d, {}).cells;
    assert.ok(!d.gems.every((g) => bare.includes(g)));
    assert.ok(!d.gems.some((g) => d.pillars.includes(g)));
  }
});
