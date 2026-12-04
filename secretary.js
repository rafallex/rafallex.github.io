"use strict";

const stoppingExplorer = document.getElementById("stopping-explorer");

if (stoppingExplorer) {
  const candidates = stoppingExplorer.querySelector("#candidate-count");
  const skips = stoppingExplorer.querySelector("#skip-count");
  const candidateValue = stoppingExplorer.querySelector("#candidate-value");
  const skipValue = stoppingExplorer.querySelector("#skip-value");
  const result = stoppingExplorer.querySelector("#stopping-result");
  const useOptimum = stoppingExplorer.querySelector("#use-optimum");
  const formatPercent = new Intl.NumberFormat("en", {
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

  candidates.addEventListener("input", updateCandidateCount);
  skips.addEventListener("input", showResult);
  useOptimum.addEventListener("click", () => {
    skips.valueAsNumber = analysis.optimalSkips[0];
    showResult();
  });

  updateCandidateCount();
  stoppingExplorer.hidden = false;
}
