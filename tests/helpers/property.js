import assert from 'node:assert/strict';

/** Deterministic 32-bit PRNG (Mulberry32) for reproducible property tests. */
function makeRng(seed = 0x9e3779b9) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shrinkNumber(value, isInt) {
  if (!Number.isFinite(value) || value === 0) return [];
  const candidates = [0];
  if (value < 0) candidates.push(-value);
  const half = isInt ? Math.trunc(value / 2) : value / 2;
  if (half !== value && half !== 0) candidates.push(half);
  const step = isInt ? (value > 0 ? value - 1 : value + 1) : Math.trunc(value);
  if (step !== value && !candidates.includes(step)) candidates.push(step);
  return candidates;
}

const arb = {
  bool: () => ({
    sample: rng => rng() < 0.5,
    shrink: v => (v ? [false] : [])
  }),
  int: (min, max) => ({
    sample: rng => min + Math.floor(rng() * (max - min + 1)),
    shrink: v => shrinkNumber(v, true).filter(c => c >= min && c <= max && c !== v)
  }),
  float: (min, max) => ({
    sample: rng => min + rng() * (max - min),
    shrink: v => shrinkNumber(v, false).filter(c => c >= min && c <= max && c !== v)
  }),
  oneOf: values => ({
    sample: rng => values[Math.floor(rng() * values.length)],
    shrink: v => {
      const idx = values.indexOf(v);
      return idx > 0 ? [values[0]] : [];
    }
  }),
  array: (elemArb, minLen = 0, maxLen = 12) => ({
    sample: rng => {
      const len = minLen + Math.floor(rng() * (maxLen - minLen + 1));
      return Array.from({ length: len }, () => elemArb.sample(rng));
    },
    shrink: arr => {
      const out = [];
      if (arr.length > minLen) {
        out.push(arr.slice(0, Math.max(minLen, Math.floor(arr.length / 2))));
        for (let i = 0; i < arr.length; i++) out.push(arr.slice(0, i).concat(arr.slice(i + 1)));
      }
      for (let i = 0; i < arr.length; i++) {
        for (const shrunk of (elemArb.shrink?.(arr[i]) || []).slice(0, 2)) {
          const copy = arr.slice();
          copy[i] = shrunk;
          out.push(copy);
        }
      }
      return out;
    }
  }),
  shuffle: items => ({
    sample: rng => {
      const copy = items.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
    shrink: () => []
  }),
  string: (alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789:-.,;*= ', minLen = 0, maxLen = 24) => ({
    sample: rng => {
      const len = minLen + Math.floor(rng() * (maxLen - minLen + 1));
      let s = '';
      for (let i = 0; i < len; i++) s += alphabet[Math.floor(rng() * alphabet.length)];
      return s;
    },
    shrink: s => (s.length > minLen ? [s.slice(0, Math.max(minLen, Math.floor(s.length / 2))), s.slice(1)] : [])
  }),
  record: shape => {
    const entries = Object.entries(shape);
    return {
      sample: rng => Object.fromEntries(entries.map(([k, a]) => [k, a.sample(rng)])),
      shrink: obj => {
        const out = [];
        for (const [k, a] of entries) {
          for (const shrunk of (a.shrink?.(obj[k]) || []).slice(0, 2)) {
            out.push({ ...obj, [k]: shrunk });
          }
        }
        return out;
      }
    };
  }
};

function failsSync(fn, value) {
  try {
    return fn(value) === false;
  } catch (err) {
    return err;
  }
}

async function failsAsync(fn, value) {
  try {
    return (await fn(value)) === false;
  } catch (err) {
    return err;
  }
}

/** Run `trials` deterministic randomized checks and shrink any failing witness. */
function forAll(arbitrary, predicate, { trials = 50, seed = 0x51f15e5, name = 'property' } = {}) {
  const rng = makeRng(seed);
  for (let trial = 0; trial < trials; trial++) {
    const sample = arbitrary.sample(rng);
    const failure = failsSync(predicate, sample);
    if (!failure) continue;
    let best = sample, bestErr = failure;
    for (let round = 0; round < 40; round++) {
      let improved = false;
      for (const candidate of arbitrary.shrink?.(best) || []) {
        const err = failsSync(predicate, candidate);
        if (err) { best = candidate; bestErr = err; improved = true; break; }
      }
      if (!improved) break;
    }
    const reason = bestErr instanceof Error ? bestErr.message : 'predicate returned false';
    assert.fail(`[PBT ${name}] failed on trial ${trial} (seed=${seed}) with minimal witness ${JSON.stringify(best)}: ${reason}`);
  }
}

async function forAllAsync(arbitrary, predicate, { trials = 25, seed = 0x51f15e5, name = 'async-property' } = {}) {
  const rng = makeRng(seed);
  for (let trial = 0; trial < trials; trial++) {
    const sample = arbitrary.sample(rng);
    const failure = await failsAsync(predicate, sample);
    if (!failure) continue;
    let best = sample, bestErr = failure;
    for (let round = 0; round < 20; round++) {
      let improved = false;
      for (const candidate of arbitrary.shrink?.(best) || []) {
        const err = await failsAsync(predicate, candidate);
        if (err) { best = candidate; bestErr = err; improved = true; break; }
      }
      if (!improved) break;
    }
    const reason = bestErr instanceof Error ? bestErr.message : 'predicate returned false';
    assert.fail(`[PBT ${name}] failed on trial ${trial} (seed=${seed}) with minimal witness ${JSON.stringify(best)}: ${reason}`);
  }
}

export { makeRng, arb, forAll, forAllAsync };
