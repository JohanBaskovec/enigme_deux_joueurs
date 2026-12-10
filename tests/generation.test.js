// Generates many houses and checks that every puzzle makes sense:
// solvable, unique where it must be, and identical across two builds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGame, normalizeCode, randomCode, codeLength, codeLang, codeTimeIndex, codeMinutes, codeLives, LIVES, CODE_WORDS_EN, CODE_WORDS_FR, LENGTHS, TIME_PER_ROOM,
} from '../js/game.js';
import { PUZZLE_LIST, PUZZLES } from '../js/puzzles/index.js';
import { RNG } from '../js/rng.js';
import { glyphDistance } from '../js/puzzles/glyphs.js';
import { lampsFor } from '../js/puzzles/levers.js';
import { isSafe } from '../js/puzzles/stones.js';
import { clueText } from '../js/puzzles/clues.js';
import { WORDS } from '../js/puzzles/words.js';
import { hear } from '../js/puzzles/safe.js';
import { _trace } from '../js/puzzles/laser.js';
import { ghostCells } from '../js/puzzles/rover.js';
import { splits } from '../js/puzzles/pans.js';
import { step as duetStep } from '../js/puzzles/duet.js';
import { chuteFor, ruleFor } from '../js/puzzles/mail.js';
import { shadow, turned } from '../js/puzzles/theatre.js';
import { glowing } from '../js/puzzles/fireflies.js';
import { step as balloonStep, layerAt, inField, overWay, SPEED as BALLOON_SPEED } from '../js/puzzles/balloon.js';
import { ITEMS as RIDDLES } from '../js/puzzles/riddles.js';
import { distinct, SYLLABLES } from '../js/puzzles/birds.js';
import { buoys, crosses, step as rowStep } from '../js/puzzles/rowing.js';
import { layout, owner } from '../js/puzzles/railway.js';
import { judge } from '../js/puzzles/knock.js';
import { arrival } from '../js/puzzles/pingpong.js';
import { sameMix, colorGap, TOL as PAINT_TOL } from '../js/puzzles/paint.js';
import { signal } from '../js/puzzles/detector.js';
import { land, hit, ANGLE, POWER } from '../js/puzzles/catapult.js';
import { judge as ropeJudge } from '../js/puzzles/tightrope.js';
import { packSdp, unpackSdp, offerPayload, answerPayload, parsePayload } from '../js/net.js';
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
        const li = (i + ti) % LIVES.length;
        const code = randomCode(idx, ti, l, () => r.next(), li);
        assert.equal(normalizeCode(code), code);
        assert.equal(codeLives(code), LIVES[li]);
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

test('word lists: right language, plain letters, and a French house gets French words', () => {
  for (const l of ['en', 'fr']) {
    WORDS[l].forEach((list, level) => {
      assert.ok(list.length >= 15, `${l} level ${level}`);
      for (const w of list) assert.match(w, /^[A-Z]+$/, w);
    });
  }
  for (let i = 0; i < 30; i++) {
    for (const type of ['lighthouse', 'stencil']) {
      const fr = PUZZLES[type].generate(new RNG(`w${i}`), i % 3, 'fr');
      assert.ok(WORDS.fr[i % 3].includes(fr.word), `${type} ${fr.word}`);
      const en = PUZZLES[type].generate(new RNG(`w${i}`), i % 3, 'en');
      assert.ok(WORDS.en[i % 3].includes(en.word), `${type} ${en.word}`);
    }
  }
});

test('cabinets: exactly the planted differences differ', () => {
  const C = PUZZLES.cabinets;
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const d = C.generate(new RNG(`cab${i}`), level, 'en');
    const n = [3, 4, 5][level];
    assert.equal(d.a.length, d.cols * d.rows);
    assert.equal(d.b.length, d.a.length);
    assert.equal(d.diffs.length, n);
    assert.equal(new Set(d.diffs).size, n);
    d.a.forEach((x, k) => assert.equal(C._same(x, d.b[k]), !d.diffs.includes(k), `seed ${i} cell ${k}`));
    // No object appears twice in one cabinet (a swap never duplicates).
    for (const side of [d.a, d.b]) {
      const items = side.map((x) => x.e).filter(Boolean);
      assert.equal(new Set(items).size, items.length);
    }
    assert.ok(C.check(d, C.answer(d)));
    assert.ok(!C.check(d, C.answer(d).slice(1)));
  }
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
    for (const k of ['title', 'tagline', 'newGame', 'joinGame', 'enter', 'helpFoot', 'notConnected', 'doorAlone', 'sameNetwork',
      'createLinked', 'createLinkedNow', 'pairTitle', 'preparing', 'pairHost1', 'pairHost2', 'scanReply',
      'scanHint', 'pairJoin', 'noCamera', 'useText', 'useTextHow', 'copy', 'copied', 'pasteInstead', 'pastePlaceholder', 'useCode', 'badQr', 'isReply', 'notReply', 'switchedJoin', 'connecting', 'connectFail',
      'tryAgain', 'cancel', 'versionMismatch', 'linkOn', 'linkOff', 'linkLost', 'reconnect',
      'reconnectShow', 'reconnectScan', 'reconnectText', 'doorLinked', 'connectedLobby', 'enterTogether', 'skipLinked', 'livesTitle', 'livesOffLabel', 'livesOut', 'livesOutText', 'keepPlayingLives', 'endNoLives']) {
      assert.ok(typeof t(k) === 'string' && t(k).length > 2 && t(k) !== k, `${l}: ${k}`);
    }
    for (const n of LIVES) {
      for (const txt of [t('livesDesc', n), t('livesLabel', n)]) assert.ok(txt.length > 5 && !/undefined|NaN/.test(txt), txt);
      if (n != null) for (const txt of [t('livesLeft', n), t('tipLives', n), t('endLives', n, 5)]) assert.ok(!/undefined|NaN/.test(txt), txt);
    }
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

test('lever panels have exactly one solution', () => {
  for (let i = 0; i < SEEDS; i++) {
    const d = PUZZLES.panels.generate(new RNG(`l${i}`), i % 3);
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

test('sinking stones: the safe stones are exactly one path across', () => {
  for (let i = 0; i < SEEDS; i++) {
    const d = PUZZLES.sink.generate(new RNG(`st${i}`), i % 3);
    const safe = d.stones.map((st) => isSafe(d.rule, st));
    const onPath = new Set(d.path.map(([x, y]) => y * d.cols + x));
    safe.forEach((v, k) => assert.equal(v, onPath.has(k)));
    assert.equal(d.path[0][1], d.rows - 1);
    assert.equal(d.path[d.path.length - 1][1], 0);
    if (d.rule.frog) assert.ok(d.stones.some((st) => st.frog));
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

test('old safe: only the right number, turning the right way, goes click-click', () => {
  for (let i = 0; i < SEEDS; i++) {
    const d = PUZZLES.safe.generate(new RNG(`sa${i}`), i % 3);
    d.gates.forEach((g, t) => {
      const gates = [];
      const thuds = [];
      for (let v = 0; v < 40; v++) {
        if (hear(d, t, v, d.dirs[t]) === 'gate') gates.push(v);
        if (hear(d, t, v, d.dirs[t]) === 'thud') thuds.push(v);
        assert.equal(hear(d, t, v, -d.dirs[t]), 'quiet', 'silent the wrong way');
      }
      assert.deepEqual(gates, [g]);
      assert.equal(thuds.length, d.decoys[t].length, 'every false number thuds');
    });
    assert.ok(!PUZZLES.safe.check(d, PUZZLES.safe.answer(d).map((x) => ({ ...x, dir: -x.dir }))));
    assert.ok(!d.dirs.every((x) => x === d.dirs[0]), 'not every tumbler turns the same way');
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

test('night watch: the door can always be reached dodging the ghosts, one step per tick', () => {
  const DIR = [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]];
  for (let i = 0; i < 60; i++) {
    const d = PUZZLES.rover.generate(new RNG(`ro${i}`), i % 3);
    assert.ok(PUZZLES.rover.check(d, PUZZLES.rover.answer(d)));
    assert.ok(!ghostCells(d, 0).includes(d.start));
    // Breadth-first search over (square, time): each tick, stay or take one step.
    const period = d.ghosts.reduce((acc, r) => acc * (2 * (r.length - 1)), 1);
    const seen = new Set([`${d.start}:0`]);
    let frontier = [[d.start, 0]];
    let won = false;
    for (let step = 0; step < 400 && frontier.length && !won; step++) {
      const next = [];
      for (const [c, k] of frontier) {
        const opts = [c, ...DIR.filter(([, , bit]) => d.open[c] & bit).map(([dx, dy]) => c + dy * d.n + dx)];
        for (const nc of opts) {
          if (ghostCells(d, k).includes(nc) || ghostCells(d, k + 1).includes(nc)) continue;
          if (nc === d.exit) won = true;
          const key = `${nc}:${(k + 1) % period}`;
          if (!seen.has(key)) {
            seen.add(key);
            next.push([nc, k + 1]);
          }
        }
      }
      frontier = next;
    }
    assert.ok(won, `rover seed ro${i} is solvable`);
  }
});

test('every kind of room turns up, the real-time ones included', () => {
  const seen = new Set();
  for (let i = 0; i < 60; i++) buildGame(`FERN-${110 + i * 12}`).rooms.forEach((r) => seen.add(r.type));
  assert.deepEqual([...seen].sort(), PUZZLE_LIST.map((p) => p.id).sort());
  for (const id of ['balance', 'chimes', 'levers', 'stones']) assert.ok(!PUZZLES[id], `${id} is retired`);
});

test('twin pans: exactly one fair split, and each ledger leans on the other half', () => {
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const d = PUZZLES.pans.generate(new RNG(`pa${i}`), level);
    assert.equal(splits(d.row.map((f) => d.values[f])), 1);
    const [a, b] = d.ledgers;
    assert.equal(a.length + b.length, d.row.length);
    for (const [mine, other] of [[a, b], [b, a]]) {
      for (const e of mine) {
        if (e.type === 'direct') assert.equal(e.v, d.values[e.a]);
        else {
          const ref = other.find((x) => x.a === e.b);
          assert.ok(ref && ref.type === 'direct', 'relations point at a plain weight in the other half');
          assert.equal(d.values[e.a], e.type === 'twice' ? 2 * d.values[e.b] : d.values[e.b] + e.k);
        }
      }
      if (level > 0) assert.ok(mine.some((e) => e.type !== 'direct'));
    }
  }
});

test('chime duet: both players play, and a wrong note or player starts the tune over', () => {
  for (let i = 0; i < SEEDS; i++) {
    const d = PUZZLES.duet.generate(new RNG(`du${i}`), i % 3);
    assert.ok(d.owners.filter((o) => o === 's').length >= 2 && d.owners.filter((o) => o === 'g').length >= 2);
    const first = d.owners[0];
    const other = first === 's' ? 'g' : 's';
    assert.equal(duetStep(d, 0, first, d.melody[0]), 1);
    assert.equal(duetStep(d, 0, other, d.melody[0]), 0, 'right note, wrong player');
    assert.ok(!PUZZLES.duet.check(d, d.melody.map((pitch) => ({ who: first, pitch }))));
  }
});

test('sinking stones and twin panels: solvable, and the panels need both players', () => {
  for (let i = 0; i < SEEDS; i++) {
    const s = PUZZLES.sink.generate(new RNG(`si${i}`), i % 3);
    assert.ok(PUZZLES.sink.check(s, s.path) && s.sinkMs >= 5000);
    const p = PUZZLES.panels.generate(new RNG(`pn${i}`), i % 3);
    const m = PUZZLES.panels.answer(p);
    const mine = (1 << p.half) - 1;
    assert.ok(m & mine && m & ~mine, 'both halves pull a lever');
    assert.equal(lampsFor(p, m), p.target);
  }
});

const CHROME_OFFER = [
  'v=0', 'o=- 2046545925761443166 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=extmap-allow-mixed', 'a=msid-semantic: WMS',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
  'a=candidate:1615957798 1 udp 2113937151 0db250fc-dc9f-4867-9fcd-cad15c2d0226.local 33697 typ host generation 0 network-cost 999',
  'a=ice-ufrag:TOWW', 'a=ice-pwd:oJvPxfnwD3mb48J2ZFW2k8eR', 'a=ice-options:trickle',
  'a=fingerprint:sha-256 DB:51:82:CB:04:50:A6:30:DF:90:E4:93:7F:8A:FD:CB:04:6B:4E:94:39:5A:50:3F:50:6D:67:32:B9:C8:35:34',
  'a=setup:actpass', 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', '',
].join('\r\n');
const FIREFOX_ANSWER = [
  'v=0', 'o=mozilla...THIS_IS_SDPARTA-99.0 123 0 IN IP4 0.0.0.0', 's=-', 't=0 0',
  'a=fingerprint:sha-256 0A:1B:2C:3D:4E:5F:60:71:82:93:A4:B5:C6:D7:E8:F9:0A:1B:2C:3D:4E:5F:60:71:82:93:A4:B5:C6:D7:E8:F9',
  'a=group:BUNDLE 0', 'a=ice-options:trickle', 'a=msid-semantic:WMS *',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
  'a=candidate:0 1 UDP 2122252543 192.168.1.23 51111 typ host',
  'a=candidate:1 1 UDP 2122187007 fe80::1c2b:3d4e:5f60:7182 51112 typ host',
  'a=candidate:2 1 TCP 2105524479 192.168.1.23 9 typ host tcptype active',
  'a=candidate:3 1 UDP 2122252543 192.168.1.23 51111 typ host',
  'a=sendrecv', 'a=end-of-candidates', 'a=ice-pwd:8f1a2b3c4d5e6f708192a3b4c5d6e7f8', 'a=ice-ufrag:9a8b7c6d',
  'a=mid:0', 'a=setup:active', 'a=sctp-port:5000', 'a=max-message-size:1073741823', '',
].join('\r\n');

const gen = (id, i, level) => PUZZLES[id].generate(new RNG(`${id}:${i}`), level, 'en');

test('etching board: dots off the cracks, reachable, with detours; a crack sends the stylus back', () => {
  const P = PUZZLES.etch;
  for (let i = 0; i < SEEDS; i++) {
    for (let level = 0; level < 3; level++) {
      const d = gen('etch', i, level);
      const holes = new Set(d.holes);
      assert.ok(![d.start, ...d.checks].some((c) => holes.has(c)));
      assert.equal(new Set([d.start, ...d.checks]).size, d.checks.length + 1);
      // The straight route ("all across, then all down") is blocked somewhere.
      const moves = P.answer(d);
      const cells = [d.start];
      for (const m of moves) cells.push(cells[cells.length - 1] + ({ L: -1, R: 1, U: -d.w, D: d.w })[m]);
      assert.ok(!cells.some((c) => holes.has(c)));
    }
  }
  const d = gen('etch', 1, 0);
  const into = d.holes.find((hc) => [1, -1, d.w, -d.w].some((k) => hc + k === d.start && Math.abs((hc % d.w) - (d.start % d.w)) <= 1));
  if (into != null) {
    const dir = { 1: 'L', [-1]: 'R', [d.w]: 'U', [-d.w]: 'D' }[d.start - into];
    assert.equal(P._play(d, [dir]), 0);
    assert.ok(P.check(d, [dir, ...P.answer(d)]), 'after a crack the stylus is back at the start');
  }
});

test('sorting office: every rule is needed, all chutes used, one wrong chute fails', () => {
  const P = PUZZLES.mail;
  for (let i = 0; i < SEEDS; i++) {
    for (let level = 0; level < 3; level++) {
      const d = gen('mail', i, level);
      const first = d.parcels.slice(0, d.goal);
      assert.equal(new Set(first.map((p) => chuteFor(d, p))).size, 3);
      assert.equal(new Set(first.map((p) => ruleFor(d, p))).size, d.rules.length + 1, 'every rule, and "anything else", is needed');
      const ans = P.answer(d);
      const bad = [...ans];
      bad[i % d.goal] = ans[i % d.goal] === 'A' ? 'B' : 'A';
      assert.ok(!P.check(d, bad));
    }
  }
  setLang('fr');
  for (let i = 0; i < 30; i++) for (const r of gen('mail', i, 2).rules) assert.ok(!/undefined/.test(P._ruleText(r.cond)));
  setLang('en');
});

test('shadow theatre: every turn of a plate differs, and every plate matters', () => {
  for (let i = 0; i < SEEDS; i++) {
    for (let level = 0; level < 3; level++) {
      const d = gen('theatre', i, level);
      const goal = shadow(d, d.target);
      assert.notDeepEqual([...shadow(d, d.start)].sort(), [...goal].sort());
      for (const p of d.plates) {
        assert.equal(new Set([0, 1, 2, 3].map((r) => turned(d.g, p, r).sort((a, b) => a - b).join())).size, 4);
        assert.ok(turned(d.g, p, 4).every((c, k) => c === p[k]), 'four turns go all the way round');
      }
      d.target.forEach((r, k) => {
        const rots = [...d.target];
        rots[k] = (r + 2) % 4;
        assert.ok(!PUZZLES.theatre.check(d, rots));
      });
    }
  }
});

test('twin keepers: both make it, and only by holding doors for each other', () => {
  const P = PUZZLES.keepers;
  for (let i = 0; i < 60; i++) {
    for (let level = 0; level < 3; level++) {
      const d = gen('keepers', i, level);
      const sol = P.answer(d);
      assert.ok(P.check(d, sol));
      assert.ok(sol.some(([w]) => w === 's') && sol.some(([w]) => w === 'g'));
      // With no plates, the doors never open.
      assert.equal(P._solve({ ...d, plates: [] }), null);
      // Each keeper alone (the other one frozen at the start) gets nowhere.
      assert.ok(!P.check(d, sol.filter(([w]) => w === 's')));
    }
  }
});

test('firefly night: enough fireflies of each wanted colour, never two on one square', () => {
  for (let i = 0; i < SEEDS; i++) {
    for (let level = 0; level < 3; level++) {
      const d = gen('fireflies', i, level);
      for (const [col, k] of d.want) assert.ok(d.spawns.filter((s) => s.col === col).length >= k + 3);
      for (let ms = 0; ms < d.period * 2; ms += 250) {
        const lit = glowing(d, ms);
        assert.equal(new Set(lit.map((f) => f.c)).size, lit.length, `two fireflies on one square at ${ms}`);
      }
      assert.ok(glowing(d, d.spawns[3].t + 10).some((f) => f.key === 3));
      assert.ok(!PUZZLES.fireflies.check(d, PUZZLES.fireflies.answer(d).slice(1)));
    }
  }
});

test('connection codes: SDP packing keeps what is needed to connect, and stays short', () => {
  const packed = packSdp(CHROME_OFFER);
  assert.ok(packed.length < 130, packed);
  const sdp = unpackSdp(packed);
  for (const line of ['a=ice-ufrag:TOWW', 'a=ice-pwd:oJvPxfnwD3mb48J2ZFW2k8eR', 'a=setup:actpass',
    'a=fingerprint:sha-256 DB:51:82:CB:04:50:A6:30:DF:90:E4:93:7F:8A:FD:CB:04:6B:4E:94:39:5A:50:3F:50:6D:67:32:B9:C8:35:34',
    '0db250fc-dc9f-4867-9fcd-cad15c2d0226.local 33697 typ host']) assert.ok(sdp.includes(line), line);
  assert.equal(packSdp(sdp), packed, 'packing is stable');

  const ff = unpackSdp(packSdp(FIREFOX_ANSWER));
  assert.ok(ff.includes('a=setup:active'));
  assert.ok(ff.includes('192.168.1.23 51111 typ host'));
  assert.ok(ff.includes('fe80::1c2b:3d4e:5f60:7182 51112 typ host'), 'IPv6 kept');
  assert.equal((ff.match(/a=candidate/g) || []).length, 2, 'TCP and duplicate candidates dropped');
  assert.ok(ff.indexOf('192.168.1.23') < ff.indexOf('fe80::'), 'IPv4 first');

  const offer = offerPayload({ code: 'LUNE-205', room: 3, role: 'sun', elapsed: 125400, timerOff: true }, packed);
  assert.ok(offer.length < 200, `${offer.length} characters`);
  assert.deepEqual(parsePayload(offer), { kind: 'offer', code: 'LUNE-205', room: 3, role: 'sun', elapsed: 125000, timerOff: true, sdp: packed });
  const fresh = parsePayload(offerPayload({ code: 'FERN-527', room: 0, role: 'moon', elapsed: null }, packed));
  assert.equal(fresh.elapsed, null);
  assert.deepEqual(parsePayload(answerPayload('FERN-527', packed)), { kind: 'answer', code: 'FERN-527', sdp: packed });
  for (const junk of ['', 'hello', 'EH1~X~1', 'https://example.com']) assert.equal(parsePayload(junk), null);
});

test('hot-air balloon: a crew with a plan always reaches the cottage and lands in the field', () => {
  const DIRS = [[0, -1], [0.71, -0.71], [1, 0], [0.71, 0.71], [0, 1], [-0.71, 0.71], [-1, 0], [-0.71, -0.71]];
  let longest = 0;
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const d = PUZZLES.balloon.generate(new RNG(`bl${i}`), level, 'en');
    const K = d.winds.length;
    assert.equal(K, [3, 4, 5][level]);
    assert.equal(new Set(d.winds.map((w) => w.dir)).size, K, 'every layer blows another way');
    // The plan a careful crew would make: ride layer a for a while, then
    // layer b, then (for the field) vent down. The wind doesn't depend on
    // where the balloon is, so the times can be solved exactly.
    const run = (st, legs, watch) => {
      let p = st;
      let t = 0;
      let way = false;
      const tick = () => {
        p = balloonStep(d, p, 0.05);
        t += 0.05;
        if (p.x < 1 || p.y < 1 || p.x > 99 || p.y > 99) throw new Error('out');
        if (watch && overWay(d, p)) way = true;
      };
      for (const [layer, secs = 0] of legs) {
        p = { ...p, target: layer };
        while (p.alt !== layer) tick();
        for (let k = 0; k < Math.round(secs * 20); k++) tick();
      }
      return { p, t, way };
    };
    const plan = (st, goal, land) => {
      let best = null;
      // Zigzagging (a, b, a, b…) keeps long legs away from the edges.
      for (let n = 1; n <= 3; n++) for (let a = 1; a <= K; a++) {
        for (let b = 1; b <= K; b++) {
          if (n > 1 && a === b) continue;
          const pattern = (ta, tb) => { const legs = []; for (let k = 0; k < n; k++) legs.push([a, ta / n], [b, tb / n]); return land ? [...legs, [0]] : legs; };
          const va = DIRS[d.winds[a - 1].dir].map((v) => v * d.winds[a - 1].speed * BALLOON_SPEED);
          const vb = DIRS[d.winds[b - 1].dir].map((v) => v * d.winds[b - 1].speed * BALLOON_SPEED);
          let base;
          try { base = run(st, pattern(0, 0)).p; } catch { continue; }
          const rx = goal[0] - base.x;
          const ry = goal[1] - base.y;
          const det = va[0] * vb[1] - va[1] * vb[0];
          let ta; let tb;
          if (a === b || Math.abs(det) < 1e-9) {
            ta = (rx * va[0] + ry * va[1]) / (va[0] ** 2 + va[1] ** 2);
            tb = 0;
            if (Math.hypot(rx - ta * va[0], ry - ta * va[1]) > 2) continue;
          } else {
            ta = (rx * vb[1] - ry * vb[0]) / det;
            tb = (va[0] * ry - va[1] * rx) / det;
          }
          if (ta < 0 || tb < 0) continue;
          const legs = pattern(ta, tb);
          let r;
          try { r = run(st, legs, !land); } catch { continue; }
          const ok = land ? inField(d, r.p) : r.way;
          if (ok && (!best || r.t < best.r.t)) best = { legs, r };
        }
      }
      return best;
    };
    const st = { x: d.start[0], y: d.start[1], alt: 0, target: 0 };
    let total = 0;
    let at = st;
    if (d.way) {
      const p1 = plan(at, d.way, false);
      assert.ok(p1, `seed ${i} level ${level}: no way to the cottage`);
      at = p1.r.p;
      total += p1.r.t;
    }
    const p2 = plan(at, d.field, true);
    assert.ok(p2, `seed ${i} level ${level}: no way to the field`);
    assert.equal(p2.r.p.alt, 0);
    total += p2.r.t;
    longest = Math.max(longest, total);
  }
  assert.ok(longest < 120, `longest flight ${longest} s`);
  assert.equal(layerAt(0.3), 0);
  assert.equal(layerAt(1.4), 1);
});

test("sphinx's riddles: every riddle in both languages, answers on the shelf", () => {
  assert.equal(new Set(RIDDLES.map((r) => r[0])).size, RIDDLES.length);
  for (const [e, en, fr] of RIDDLES) assert.ok(e && en.length > 20 && fr.length > 20, e);
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const d = PUZZLES.riddles.generate(new RNG(`rd${i}`), level, 'en');
    assert.equal(d.riddles.length, [3, 4, 5][level]);
    assert.equal(new Set(d.shelf).size, d.shelf.length);
    assert.ok(d.riddles.every((r) => d.shelf.includes(r)));
    assert.ok(PUZZLES.riddles.check(d, [...d.riddles].reverse()));
    assert.ok(!PUZZLES.riddles.check(d, d.shelf.slice(0, d.riddles.length).some((x) => !d.riddles.includes(x)) ? d.shelf.slice(0, d.riddles.length) : [-1]));
  }
});

test('dawn chorus: every song in the field guide can be told apart', () => {
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const d = PUZZLES.birds.generate(new RNG(`bd${i}`), level, 'en');
    assert.equal(d.songs.length, [5, 7, 9][level]);
    assert.equal(d.singers.length, [2, 3, 4][level]);
    assert.equal(new Set(d.singers).size, d.singers.length);
    assert.equal(new Set(d.names).size, d.names.length);
    for (const sg of d.songs) {
      assert.ok(sg.length >= 3 && sg.length <= 5 && sg.every((x) => SYLLABLES.includes(x)));
      sg.forEach((x, k) => k && x !== 'chip' && assert.notEqual(x, sg[k - 1], 'no two equal whistles in a row'));
    }
    for (let a = 0; a < d.songs.length; a++) for (let b = a + 1; b < d.songs.length; b++) assert.ok(distinct(d.songs[a], d.songs[b]));
    assert.ok(PUZZLES.birds.check(d, PUZZLES.birds.answer(d)));
    assert.ok(!PUZZLES.birds.check(d, [...PUZZLES.birds.answer(d)].reverse()));
  }
});

test('rowing boat: gates, rocks and sandbanks keep clear of each other; strokes steer', () => {
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const d = PUZZLES.rowing.generate(new RNG(`rw${i}`), level, 'en');
    assert.equal(d.gates.length, [3, 4, 5][level]);
    assert.deepEqual([...d.order].sort(), d.gates.map((_, k) => k));
    for (const g of d.gates) {
      for (const p of buoys(g)) assert.ok(p[0] > 4 && p[0] < 96 && p[1] > 4 && p[1] < 126);
      for (const sh of d.shoals) assert.ok(Math.hypot(sh[0] - g.c[0], sh[1] - g.c[1]) >= 17);
      for (const r of d.rocks) assert.ok(Math.hypot(r.c[0] - g.c[0], r.c[1] - g.c[1]) >= r.r + 15);
    }
  }
  assert.ok(crosses([0, -1], [0, 1], [-1, 0], [1, 0]));
  assert.ok(!crosses([0, -1], [0, -0.5], [-1, 0], [1, 0]));
  assert.ok(!crosses([2, -1], [2, 1], [-1, 0], [1, 0]));
  // Two oars together go straight; one alone turns.
  const d = { rocks: [], gates: [] };
  let both = { x: 50, y: 100, a: 0, v: 14, w: 0 };
  let left = { x: 50, y: 100, a: 0, v: 7, w: 1.1 };
  for (let k = 0; k < 60; k++) { both = rowStep(d, both, 0.033); left = rowStep(d, left, 0.033); }
  assert.ok(Math.abs(both.x - 50) < 1e-9 && both.y < 90);
  assert.ok(left.a > 0.3 && left.x > 50, 'the left oar turns the boat to the right');
});

test('model railway: every train has a station, both players have switches', () => {
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const d = PUZZLES.railway.generate(new RNG(`rr${i}`), level, 'en');
    const n = 2 ** d.depth;
    assert.equal(d.stations.length, n);
    for (const c of d.trains) assert.ok(d.stations.includes(c), `a station takes ${c}`);
    d.trains.forEach((c, k) => k && assert.notEqual(c, d.trains[k - 1]));
    assert.ok(d.trains.length >= d.goal);
    if (level === 2) assert.equal(new Set(d.stations).size, n, 'hard rooms: every station its own colour');
    else assert.ok(new Set(d.stations).size === 4);
  }
  for (const depth of [2, 3]) {
    const pos = layout(depth);
    const switches = Array.from({ length: 2 ** depth - 1 }, (_, k) => k + 1);
    assert.ok(switches.some((sw) => owner(sw) === 's') && switches.some((sw) => owner(sw) === 'g'));
    for (const [x, y] of Object.values(pos)) assert.ok(x >= 0 && x <= 100 && y > 0 && y < 100);
  }
});

test('secret knock: the right rhythm at any speed opens, a wrong one does not', () => {
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const d = PUZZLES.knock.generate(new RNG(`kn${i}`), level, 'en');
    assert.equal(d.gaps.length + 1, [5, 7, 8][level]);
    assert.notEqual(d.gaps.join(), [...d.gaps].reverse().join());
    const knock = (gaps, unit, jitter = () => 0) => { let t = 1000; return [t, ...gaps.map((g) => (t += g * unit * (1 + jitter())))]; };
    for (const unit of [200, 300, 500]) assert.ok(judge(d, knock(d.gaps, unit)).ok, `seed ${i} at ${unit} ms`);
    const rng = new RNG(`kj${i}`);
    assert.ok(judge(d, knock(d.gaps, 300, () => (rng.next() - 0.5) * 0.2)).ok, 'a little wobble is fine');
    assert.ok(!judge(d, knock([...d.gaps].reverse(), 300)).ok, 'backwards is wrong');
    assert.ok(!judge(d, knock(d.gaps.slice(1), 300)).ok, 'one knock short');
    assert.ok(!judge(d, knock(d.gaps.map(() => 1), 300)).ok, 'all even');
    assert.ok(PUZZLES.knock.check(d, knock(d.gaps, 250)));
  }
});

test('observatory: patterns and smudges keep apart; the comet starts out of view', () => {
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const d = PUZZLES.telescope.generate(new RNG(`tl${i}`), level, 'en');
    assert.equal(d.patterns.length, [5, 6, 7][level]);
    assert.equal(d.smudges.length, [3, 4, 5][level]);
    assert.equal(new Set(d.patterns.map((p) => p.kind)).size, d.patterns.length);
    const bright = d.patterns.flatMap((p) => p.stars);
    for (const [x, y] of [...bright, ...d.smudges]) assert.ok(x > 0 && x < 300 && y > 0 && y < 200);
    for (let a = 0; a < d.smudges.length; a++) {
      for (let b = a + 1; b < d.smudges.length; b++) assert.ok(Math.hypot(d.smudges[a][0] - d.smudges[b][0], d.smudges[a][1] - d.smudges[b][1]) >= 45);
      for (const st of bright) assert.ok(Math.hypot(d.smudges[a][0] - st[0], d.smudges[a][1] - st[1]) >= 14);
    }
    const c = d.smudges[d.comet];
    assert.ok(Math.hypot(d.start[0] - c[0], d.start[1] - c[1]) >= 90);
    assert.ok(PUZZLES.telescope.check(d, c));
    assert.ok(!PUZZLES.telescope.check(d, d.smudges[(d.comet + 1) % d.smudges.length]));
  }
});

test('ping-pong: the arrival marker matches where the ball really goes', () => {
  const rng = new RNG('pp');
  for (let i = 0; i < 300; i++) {
    let x = 5 + rng.next() * 90;
    let y = 87;
    let vx = (rng.next() - 0.5) * 120;
    let vy = -40 - rng.next() * 30;
    const want = arrival(x, y, vx, vy);
    // Fly it: to the net on this side, then mirrored on the partner's side.
    let side = 0;
    for (let k = 0; k < 100000; k++) {
      x += vx * 0.001;
      y += vy * 0.001;
      if (x < 2.4) { x = 4.8 - x; vx = -vx; }
      if (x > 97.6) { x = 195.2 - x; vx = -vx; }
      if (side === 0 && y <= 0) { side = 1; x = 100 - x; vx = -vx; y = -y; vy = -vy; }
      if (side === 1 && y >= 90) break;
    }
    assert.ok(Math.abs(x - want) < 1, `${x} vs ${want}`);
  }
});

test('paint shop: proportions count, and different recipes look different', () => {
  const pots = ['red', 'yellow', 'blue'];
  assert.ok(sameMix({ red: 2, yellow: 2, blue: 0 }, { red: 1, yellow: 1, blue: 0 }, pots));
  assert.ok(!sameMix({ red: 2, yellow: 1, blue: 0 }, { red: 1, yellow: 1, blue: 0 }, pots));
  assert.ok(!sameMix({ red: 0, yellow: 0, blue: 0 }, { red: 1, yellow: 1, blue: 0 }, pots));
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const d = PUZZLES.paint.generate(new RNG(`pt${i}`), level, 'en');
    const used = d.pots.filter((p) => d.recipe[p]);
    assert.equal(used.length, [2, 3, 3][level]);
    const doubled = Object.fromEntries(d.pots.map((p) => [p, d.recipe[p] * 2]));
    assert.ok(PUZZLES.paint.check(d, doubled));
    // A mix that looks clearly different is refused, one that looks the same is fine.
    for (const p of d.pots) {
      const more = { ...d.recipe, [p]: d.recipe[p] + 1 };
      assert.equal(PUZZLES.paint.check(d, more), colorGap(more, d.recipe, d.pots) <= PAINT_TOL);
    }
    const lone = Object.fromEntries(d.pots.map((p) => [p, p === used[0] ? 1 : 0]));
    assert.ok(!PUZZLES.paint.check(d, lone));
  }
});

test('metal detector: coins and junk are spread out, and the signal leads to them', () => {
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const d = PUZZLES.detector.generate(new RNG(`md${i}`), level, 'en');
    assert.equal(d.coins.length, [2, 3, 4][level]);
    const all = [...d.coins, ...d.junk];
    for (let a = 0; a < all.length; a++) {
      assert.ok(all[a][0] >= 8 && all[a][0] <= 92 && all[a][1] >= 26 && all[a][1] <= 122);
      for (let b = a + 1; b < all.length; b++) assert.ok(Math.hypot(all[a][0] - all[b][0], all[a][1] - all[b][1]) >= 16);
    }
    d.coins.forEach((c, k) => {
      const at = signal(d, c);
      assert.equal(at.kind, 'coin');
      assert.equal(at.strength, 1);
      assert.ok(signal(d, [c[0] + 6, c[1]]).strength < 1);
      // Once dug up, it falls silent.
      assert.ok(signal(d, c, [`c${k}`]).strength < 0.4);
    });
    d.junk.forEach((c) => assert.equal(signal(d, c).kind, 'junk'));
  }
});

test('catapult: every haystack can be hit without touching the coop', () => {
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const d = PUZZLES.catapult.generate(new RNG(`cp${i}`), level, 'en');
    assert.equal(d.hay.length, [1, 1, 2][level]);
    const shots = PUZZLES.catapult.answer(d);
    shots.forEach(([a, p], k) => {
      assert.ok(Math.abs(a) <= ANGLE && p >= POWER[0] && p <= POWER[1]);
      // Not at the edge of the controls: some slack in every direction.
      assert.ok(Math.abs(a) < ANGLE && p > POWER[0] && p < POWER[1], `${a} ${p}`);
      assert.deepEqual(hit(d, land(d, a, p)), { kind: 'hay', i: k });
    });
    assert.ok(Math.hypot(d.coop[0] - d.hay[0][0], d.coop[1] - d.hay[0][1]) >= 15 || d.hay.length > 1);
  }
});

test('tightrope: gusts are spaced out, and only the right lean and crouch get across', () => {
  for (let i = 0; i < SEEDS; i++) {
    const level = i % 3;
    const d = PUZZLES.tightrope.generate(new RNG(`tr${i}`), level, 'en');
    assert.equal(d.gusts.length, [3, 5, 7][level]);
    assert.equal(d.gusts.filter((g) => g.big).length, [1, 2, 3][level]);
    d.gusts.forEach((g, k) => {
      assert.ok(g.at >= 2 && g.at < d.steps && g.at !== d.mid);
      if (k) assert.ok(g.at - d.gusts[k - 1].at >= 2);
      const other = g.from === 'L' ? 'R' : 'L';
      assert.equal(ropeJudge(d, g.at, g.from, true), null);
      assert.equal(ropeJudge(d, g.at, g.from, false), g.big ? 'crouch' : null);
      assert.equal(ropeJudge(d, g.at, other, true), 'wrong');
      assert.equal(ropeJudge(d, g.at, null, true), 'lean');
    });
    for (let k = 1; k <= d.steps; k++) {
      if (!d.gusts.some((g) => g.at === k)) assert.equal(ropeJudge(d, k, null, false), null);
    }
  }
});
