"use strict";

(() => {
  const stoppingCalculator = document.getElementById("stopping-calculator");

  if (stoppingCalculator) {
    const candidates = stoppingCalculator.querySelector("#candidate-count");
    const skips = stoppingCalculator.querySelector("#skip-count");
    const candidateValue = stoppingCalculator.querySelector("#candidate-value");
    const skipValue = stoppingCalculator.querySelector("#skip-value");
    const result = stoppingCalculator.querySelector("#stopping-result");
    const useOptimum = stoppingCalculator.querySelector("#use-optimum");
    const chart = stoppingCalculator.querySelector("#stopping-chart");
    const simulate = stoppingCalculator.querySelector("#secretary-simulate");
    const simulation = stoppingCalculator.querySelector("#secretary-simulation");
    const trials = 1000;
    const formatCount = new Intl.NumberFormat("en-GB");
    const canvas = chart.querySelector("canvas");
    const context = canvas.getContext("2d");
    const formatPercent = new Intl.NumberFormat("en-GB", {
      style: "percent",
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    });
    let analysis;

    function calculateThresholds(count) {
      const probabilities = [1 / count];
      let harmonicTail = 0;

      // For r >= 1, the chance of success is (r / count) times the sum of 1 / j from r to count - 1.
      for (let skipped = count - 1; skipped >= 1; skipped -= 1) {
        harmonicTail += 1 / skipped;
        probabilities[skipped] = (skipped / count) * harmonicTail;
      }

      const bestProbability = Math.max(...probabilities);
      const optimalSkips = probabilities.flatMap((probability, skipped) =>
        bestProbability - probability <= Number.EPSILON ? [skipped] : []
      );
      return { probabilities, bestProbability, optimalSkips };
    }

    function drawChart() {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!context || width === 0 || height === 0) return;

      const scale = window.devicePixelRatio || 1;
      const pixelWidth = Math.round(width * scale);
      const pixelHeight = Math.round(height * scale);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }

      const style = getComputedStyle(canvas);
      const color = (name) => style.getPropertyValue(name).trim();
      const { probabilities, bestProbability, optimalSkips } = analysis;
      const maximumPercent = Math.ceil(bestProbability * 10) * 10;
      const lastSkip = probabilities.length - 1;
      const left = 38;
      const right = width - 16;
      const top = 12;
      const bottom = height - 33;
      const x = (skip) => left + (right - left) * skip / lastSkip;
      const y = (chance) => bottom - (bottom - top) * chance * 100 / maximumPercent;

      context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
      context.clearRect(0, 0, width, height);
      context.font = `12px ${style.fontFamily}`;
      context.fillStyle = color("--muted");
      context.strokeStyle = color("--line");
      context.lineWidth = 1;
      context.textAlign = "right";
      context.textBaseline = "middle";
      context.beginPath();
      for (let percent = 0; percent <= maximumPercent; percent += 10) {
        const position = y(percent / 100);
        context.moveTo(left, position);
        context.lineTo(right, position);
        context.fillText(`${percent}%`, left - 12, position);
      }
      context.stroke();

      context.textAlign = "center";
      for (const skip of new Set([0, Math.round(lastSkip / 2), lastSkip])) {
        context.fillText(String(skip), x(skip), bottom + 10);
      }
      context.fillText("Candidates skipped", (left + right) / 2, height - 6);

      const limit = 1 / Math.E;
      if (limit * 100 <= maximumPercent) {
        context.save();
        context.strokeStyle = color("--ink");
        context.fillStyle = color("--ink");
        context.setLineDash([5, 4]);
        context.beginPath();
        context.moveTo(left, y(limit));
        context.lineTo(right, y(limit));
        context.stroke();
        context.textAlign = "right";
        context.textBaseline = "bottom";
        context.fillText("1/e ≈ 36.8%", right, y(limit) - 3);
        context.restore();
      }

      context.strokeStyle = color("--accent");
      context.lineWidth = 2;
      context.lineJoin = "round";
      context.beginPath();
      context.moveTo(x(0), y(probabilities[0]));
      for (let skip = 1; skip <= lastSkip; skip += 1) {
        context.lineTo(x(skip), y(probabilities[skip]));
      }
      context.stroke();

      context.fillStyle = color("--paper");
      for (const skip of optimalSkips) {
        const centerX = x(skip);
        const centerY = y(probabilities[skip]);
        const radius = 8;
        context.beginPath();
        context.moveTo(centerX, centerY - radius);
        context.lineTo(centerX + radius, centerY);
        context.lineTo(centerX, centerY + radius);
        context.lineTo(centerX - radius, centerY);
        context.closePath();
        context.fill();
        context.stroke();
      }

      const selected = skips.valueAsNumber;
      context.strokeStyle = color("--paper");
      context.fillStyle = color("--stopping-selected");
      context.beginPath();
      context.arc(x(selected), y(probabilities[selected]), 4.5, 0, 2 * Math.PI);
      context.fill();
      context.stroke();
    }

    function showResult() {
      const skipped = skips.valueAsNumber;
      const chance = formatPercent.format(analysis.probabilities[skipped]);
      const bestChance = formatPercent.format(analysis.bestProbability);
      const bestThreshold = analysis.optimalSkips.join(" or ");
      const bestSummary = analysis.optimalSkips.length === 1
        ? `The highest chance is ${bestChance} when you skip ${bestThreshold}.`
        : `Skipping ${bestThreshold} gives the same highest chance, ${bestChance}.`;
      const summary = `Skipping ${skipped} of ${candidates.value} candidates gives a ${chance} chance of choosing the best. ${bestSummary}`;

      skipValue.textContent = String(skipped);
      if (result.textContent !== summary) result.textContent = summary;
      drawChart();
    }

    // Random orders of ranks 1..count (1 is best): skip the first `skipped`, then take the
    // first candidate better than everyone skipped. Counts how often that is the best.
    function runSimulation(count, skipped) {
      const order = new Int32Array(count);
      let wins = 0;
      for (let trial = 0; trial < trials; trial += 1) {
        for (let index = 0; index < count; index += 1) order[index] = index + 1;
        for (let index = count - 1; index > 0; index -= 1) {
          const swap = Math.floor(Math.random() * (index + 1));
          const held = order[index];
          order[index] = order[swap];
          order[swap] = held;
        }
        let bestSkipped = count + 1;
        for (let index = 0; index < skipped; index += 1) bestSkipped = Math.min(bestSkipped, order[index]);
        for (let index = skipped; index < count; index += 1) {
          if (order[index] < bestSkipped) {
            if (order[index] === 1) wins += 1;
            break;
          }
        }
      }
      return wins;
    }

    function clearSimulation() {
      simulation.textContent = "";
    }

    function updateCandidateCount() {
      const count = candidates.valueAsNumber;
      const skipped = skips.valueAsNumber;
      skips.max = String(count - 1);
      skips.valueAsNumber = Math.min(skipped, count - 1);
      candidateValue.textContent = String(count);
      analysis = calculateThresholds(count);
      showResult();
    }

    candidates.addEventListener("input", () => {
      clearSimulation();
      updateCandidateCount();
    });
    skips.addEventListener("input", () => {
      clearSimulation();
      showResult();
    });
    useOptimum.addEventListener("click", () => {
      if (skips.valueAsNumber !== analysis.optimalSkips[0]) clearSimulation();
      skips.valueAsNumber = analysis.optimalSkips[0];
      showResult();
    });
    simulate.addEventListener("click", () => {
      const skipped = skips.valueAsNumber;
      const wins = runSimulation(candidates.valueAsNumber, skipped);
      const exact = formatPercent.format(analysis.probabilities[skipped]);
      simulation.textContent = `Simulation: chose the best candidate in ${formatCount.format(wins)} of ${formatCount.format(trials)} random orders (exact: ${exact}). Each run gives a slightly different count.`;
    });

    updateCandidateCount();
    document.getElementById("stopping-fallback").hidden = true;
    stoppingCalculator.hidden = false;
    if (context) {
      chart.hidden = false;
      drawChart();
      if ("ResizeObserver" in window) new ResizeObserver(drawChart).observe(canvas);
      window.addEventListener("resize", drawChart);
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", drawChart);
      window.matchMedia("(forced-colors: active)").addEventListener("change", drawChart);
      document.fonts?.ready.then(drawChart);
    }
  }
})();
