// The stepping-stones pond, shared by the sinking stones: numbered, coloured
// stones, a rule for the safe ones, and exactly the stones of one path safe,
// so the rule leads to a single way across.

const COLORS = ['red', 'blue', 'green', 'yellow'];

function testAtom(a, st) {
  switch (a.k) {
    case 'color': return st.color === a.v;
    case 'even': return st.num % 2 === 0;
    case 'odd': return st.num % 2 === 1;
    case 'gt': return st.num > a.v;
    case 'lt': return st.num < a.v;
    default: return false;
  }
}

export function isSafe(rule, st) {
  if (rule.frog && st.frog) return true;
  return testAtom(rule.base, st) && !(rule.excl && testAtom(rule.excl, st));
}

function numberAtom(rng) {
  const k = rng.pick(['even', 'odd', 'gt', 'lt']);
  if (k === 'gt') return { k, v: rng.int(3, 5) };
  if (k === 'lt') return { k, v: rng.int(5, 7) };
  return { k };
}

export function generate(rng, level) {
  const cols = [4, 5, 5][level];
  const rows = [5, 5, 6][level];
  for (;;) {
    const base = rng.chance(0.5) ? { k: 'color', v: rng.pick(COLORS) } : numberAtom(rng);
    let excl = null;
    if (level >= 1) excl = base.k === 'color' ? numberAtom(rng) : { k: 'color', v: rng.pick(COLORS) };
    const rule = { base, excl, frog: level === 2 };

    // A path from the bottom row to the top row (up, left, right moves).
    let x = rng.int(0, cols - 1);
    let y = rows - 1;
    const path = [[x, y]];
    const onPath = (px, py) => path.some(([a, b]) => a === px && b === py);
    let side = 0;
    while (y > 0 && path.length < cols * rows) {
      const opts = [];
      if (side < 2) {
        if (x > 0 && !onPath(x - 1, y)) opts.push([-1, 0]);
        if (x < cols - 1 && !onPath(x + 1, y)) opts.push([1, 0]);
      }
      opts.push([0, -1], [0, -1]);
      const [dx, dy] = rng.pick(opts);
      side = dy ? 0 : side + 1;
      x += dx;
      y += dy;
      path.push([x, y]);
    }

    const stones = [];
    let frogs = 0;
    for (let yy = 0; yy < rows; yy++) {
      for (let xx = 0; xx < cols; xx++) {
        const want = onPath(xx, yy);
        let st;
        // On the frog level, a few path stones are only safe thanks to a frog.
        if (want && rule.frog && frogs < 2 && rng.chance(0.3)) {
          do st = { color: rng.pick(COLORS), num: rng.int(1, 9), frog: true };
          while (isSafe({ ...rule, frog: false }, st));
          frogs++;
        } else {
          do st = { color: rng.pick(COLORS), num: rng.int(1, 9), frog: false };
          while (isSafe(rule, st) !== want);
        }
        stones.push(st);
      }
    }
    if (rule.frog && frogs === 0) continue;
    return { cols, rows, rule, stones, path };
  }
}

export const answer = (d) => d.path;

/** Simulates hops; true once the top row is reached on safe stones. */
export function check(d, hops) {
  let cur = null;
  for (const [x, y] of hops) {
    if (cur && Math.abs(cur[0] - x) + Math.abs(cur[1] - y) !== 1) continue;
    if (!cur && y !== d.rows - 1) continue;
    if (!isSafe(d.rule, d.stones[y * d.cols + x])) {
      cur = null;
      continue;
    }
    cur = [x, y];
    if (y === 0) return true;
  }
  return false;
}
