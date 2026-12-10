// Lever wiring helpers, shared by the twin lever panels: each lever FLIPS its
// lamps, so a puzzle is a tiny XOR system with exactly one solution when the
// wiring is independent.

export const LAMPS = [
  { shape: 'star', color: 'yellow' },
  { shape: 'moon', color: 'blue' },
  { shape: 'heart', color: 'pink' },
  { shape: 'diamond', color: 'green' },
  { shape: 'circle', color: 'orange' },
  { shape: 'triangle', color: 'purple' },
];

/** Is the set of n bitmasks linearly independent over GF(2)? */
export function independent(masks) {
  const basis = [];
  for (let m of masks) {
    for (const b of basis) m = Math.min(m, m ^ b);
    if (!m) return false;
    basis.push(m);
  }
  return true;
}

export function lampsFor(d, leverMask) {
  let out = 0;
  d.wiring.forEach((m, i) => {
    if (leverMask & (1 << i)) out ^= m;
  });
  return out;
}
