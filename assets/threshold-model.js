"use strict";

// Keep the shapes and noise fixed so only the lighting changes between trials.
function makeRiceField(size) {
  let seed = 1342;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const truth = new Uint8Array(size * size);
  const base = new Uint8ClampedArray(truth.length);
  const light = new Float32Array(truth.length);
  const grains = [];
  for (let i = 0; i < 500; i++) {
    const x = random() * size;
    const y = random() * size;
    const length = 13 + 8 * random();
    if (grains.some(g => Math.hypot(g.x - x, g.y - y) < (length + g.length) * .96)) continue;
    const angle = random() * Math.PI;
    grains.push({ x, y, length, width: 5 + random() * 3, cos: Math.cos(angle),
      sin: Math.sin(angle), brightness: 186 + 30 * random() });
  }

  for (let i = 0; i < base.length; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    light[i] = (2 * x / (size - 1) - 1) * .87;
    const noise = 9 * (random() + random() + random() - 1.5);
    base[i] = 81 + noise + 3 * Math.sin(x / 12 + y / 16) + 2 * Math.cos(y / 5);
  }
  for (const grain of grains) {
    const { x, y, length, width, cos, sin, brightness } = grain;
    for (let row = Math.max(0, Math.floor(y - length)); row <= y + length && row < size; row++) {
      for (let col = Math.max(0, Math.floor(x - length)); col <= x + length && col < size; col++) {
        const u = ((col - x) * cos + (row - y) * sin) / length;
        const v = ((row - y) * cos - (col - x) * sin) / width + .16 * u * u;
        const d = u * u + v * v;
        if (d > 1) continue;
        const i = row * size + col;
        truth[i] = 1;
        base[i] = brightness - 57 * d * d - 15 * v + 5 * Math.cos(13 * v) + 22 * (random() - .5);
      }
    }
  }

  return { base, light, truth };
}

function lightRiceField(field, strength, correct) {
  const values = new Uint8ClampedArray(field.base.length);
  const histogram = new Uint32Array(256);
  const foreground = new Uint32Array(256);
  for (let i = 0; i < values.length; i++) {
    const offset = Math.round(field.light[i] * strength);
    values[i] = field.base[i] + offset;
    // Subtract the known ramp from the recorded (clipped) 8-bit intensities.
    if (correct) values[i] -= offset;
    histogram[values[i]]++;
    foreground[values[i]] += field.truth[i];
  }
  return { values, histogram, foreground };
}

// All cutoffs use the same rule as the MATLAB masks: foreground if intensity > t.
function findCutoffs({ histogram, foreground }) {
  const n = histogram.reduce((sum, count) => sum + count, 0);
  const total = histogram.reduce((sum, count, level) => sum + count * level, 0);
  const positives = foreground.reduce((sum, count) => sum + count, 0);
  let below = 0, intensity = 0, missed = 0;
  let otsu = 0, best = 0, maxVariance = -1, maxOverlap = -1;
  const midpoints = [], variances = [];
  for (let t = 0; t < 256; t++) {
    below += histogram[t];
    intensity += t * histogram[t];
    missed += foreground[t];
    const above = n - below;
    if (below && above) {
      const lowMean = intensity / below;
      const highMean = (total - intensity) / above;
      midpoints[t] = (lowMean + highMean) / 2;
      const variance = (below / n) * (above / n) * (lowMean - highMean) ** 2;
      variances[t] = variance;
      if (variance > maxVariance) {
        maxVariance = variance;
        otsu = t;
      }
    }

    // Only the reference cutoff gets to see the known grain locations.
    const hits = positives - missed;
    const overlap = hits / (above + missed);
    if (overlap > maxOverlap) {
      maxOverlap = overlap;
      best = t;
    }
  }

  // Otsu's score for each cutoff, relative to the best one (0 where one side is empty).
  const score = Array.from({ length: 256 }, (_, t) =>
    variances[t] === undefined || maxVariance <= 0 ? 0 : variances[t] / maxVariance);

  let iterative = Math.floor(total / n + .2);
  const steps = [iterative];
  // A fractional threshold and its floor give identical masks on 8-bit pixels.
  while (midpoints[iterative] !== undefined) {
    const next = Math.floor(midpoints[iterative]);
    if (next === iterative) break;
    iterative = next;
    steps.push(iterative);
  }
  return { otsu, iterative, best, score, steps };
}
