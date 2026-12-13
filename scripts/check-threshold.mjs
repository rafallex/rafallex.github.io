// Run from the repository root with node scripts/check-threshold.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const model = { Math };
runInNewContext(readFileSync(new URL("../assets/threshold-model.js", import.meta.url), "utf8"), model);
const field = model.makeRiceField(320);

// Cross-check the browser's cumulative sums with direct splits of the histogram.
function reference(histogram, foreground) {
  const groups = [];
  let otsu, best, maxVariance = -1, maxOverlap = -1;
  for (let t = 0; t <= 255; t++) {
    let n0 = 0, n1 = 0, sum0 = 0, sum1 = 0, hits = 0, missed = 0;
    for (let i = 0; i <= 255; i++) {
      if (i <= t) {
        n0 += histogram[i];
        sum0 += i * histogram[i];
        missed += foreground[i];
      } else {
        n1 += histogram[i];
        sum1 += i * histogram[i];
        hits += foreground[i];
      }
    }
    const overlap = hits / (n1 + missed);
    if (overlap > maxOverlap) {
      maxOverlap = overlap;
      best = t;
    }
    if (!n0 || !n1) continue;
    const mean = (sum0 + sum1) / (n0 + n1);
    const variance = n0 * (sum0 / n0 - mean) ** 2 + n1 * (sum1 / n1 - mean) ** 2;
    if (variance > maxVariance) {
      maxVariance = variance;
      otsu = t;
    }
    groups[t] = (sum0 / n0 + sum1 / n1) / 2;
  }
  let split = histogram.reduce((s, n, i) => s + n * i, 0) / field.truth.length + .2;
  for (let i = 0; i < 256; i++) {
    const next = groups[Math.floor(split)];
    if (split === next) return { otsu, iterative: Math.floor(split), best };
    split = next;
  }
  assert.fail("Iteration did not converge");
}

for (let light = 0; light <= 100; light++) {
  for (const corrected of [false, true]) {
    const sample = model.lightRiceField(field, light, corrected);
    const all = new Uint32Array(256);
    const rice = new Uint32Array(256);
    sample.values.forEach((value, i) => {
      all[value]++;
      if (field.truth[i]) rice[value]++;
    });
    const expected = reference(all, rice);
    const label = "Lighting " + light + ", correction " + corrected;
    const { otsu, iterative, best, score, steps } = model.findCutoffs(sample);
    assert.deepEqual({ otsu, iterative, best }, expected, label);
    // The trace must end where the iteration stopped, and the score must peak at Otsu's cutoff.
    assert.ok(steps.length >= 1, label);
    assert.equal(steps[steps.length - 1], iterative, label);
    assert.equal(score.length, 256, label);
    assert.equal(score[otsu], 1, label);
    assert.ok(score.every(s => s >= 0 && s <= 1), label);
  }
}

// The default example deliberately gives the two methods different masks.
const initial = model.lightRiceField(field, 58, false);
const { otsu, iterative, best } = model.findCutoffs(initial);
assert.deepEqual({ otsu, iterative, best }, { otsu: 133, iterative: 118, best: 137 });
console.log("Thresholding lab passed all 202 lighting and correction settings.");
