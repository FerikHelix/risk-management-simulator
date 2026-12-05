// Seeded random streams. Each path gets two independent streams derived only from
// (seed, pathIndex), so results do not depend on how paths are split across workers.

export type Rng = () => number;

export const OUTCOME_STREAM = 0;
export const AUX_STREAM = 1;

/** SplitMix32: used only to expand a 32-bit key into sfc32 state. */
export function splitmix32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x9e3779b9) | 0;
    let t = a ^ (a >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t ^= t >>> 15;
    t = Math.imul(t, 0x735a2d97);
    t ^= t >>> 15;
    return t >>> 0;
  };
}

/** sfc32: small fast counter generator. Returns uniform floats in [0, 1). */
export function sfc32(a: number, b: number, c: number, d: number): Rng {
  return () => {
    a |= 0; b |= 0; c |= 0; d |= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

function key(seed: number, pathIndex: number, stream: number): number {
  let h = Math.imul(seed | 0, 0x9e3779b1);
  h ^= Math.imul((pathIndex + 1) | 0, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae3d);
  h ^= Math.imul((stream + 1) | 0, 0x27d4eb2f);
  return (h ^ (h >>> 16)) | 0;
}

export function pathRng(seed: number, pathIndex: number, stream: number): Rng {
  const sm = splitmix32(key(seed, pathIndex, stream));
  const r = sfc32(sm(), sm(), sm(), sm());
  for (let i = 0; i < 12; i++) r(); // discard warm-up output
  return r;
}
