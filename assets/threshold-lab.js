"use strict";

(() => {
  const lab = document.getElementById("threshold-lab");
  const byId = id => document.getElementById(id);
  const input = byId("rice-input");
  const source = input.getContext("2d");
  const mask = byId("rice-mask").getContext("2d");
  if (!source || !mask) return;

  const field = makeRiceField(input.width);
  const image = source.createImageData(input.width, input.height);
  const result = mask.createImageData(input.width, input.height);
  const buttons = [...lab.querySelectorAll("[data-method]")];
  const cutoff = byId("cutoff");
  const gradient = byId("gradient");
  const correction = byId("correct-light");
  const errors = byId("show-errors");
  const share = byId("threshold-link");
  const status = byId("threshold-status");
  const count = new Intl.NumberFormat("en-GB");
  const histogramLabel = byId("rice-histogram").getAttribute("aria-label");
  let sample, cutoffs, method, shareRequest = 0;

  function updateLighting() {
    sample = lightRiceField(field, gradient.valueAsNumber, correction.checked);
    cutoffs = findCutoffs(sample);
    buttons.forEach(button => {
      button.querySelector("span").textContent = cutoffs[button.dataset.method];
    });
    for (let i = 0; i < sample.values.length; i++) {
      const j = i * 4;
      image.data[j] = image.data[j + 1] = image.data[j + 2] = sample.values[i];
      image.data[j + 3] = 255;
    }
    source.putImageData(image, 0, 0);
    byId("rice-label").textContent = correction.checked ? "Corrected input" : "Synthetic input";
    byId("rice-description").textContent = correction.checked
      ? "The known lighting gradient has been subtracted from the synthetic image."
      : gradient.valueAsNumber ? "Rice on a background that brightens from left to right." : "Evenly lit grains of rice.";
    byId("gradient-value").textContent = gradient.value + "%";
    gradient.setAttribute("aria-valuetext", gradient.value + "%");
    // Scale to the interior bins, so pixels clipped at 0 or 255 do not flatten the rest.
    const bins = sample.histogram;
    const peak = Math.max(...bins.subarray(1, 255)) || Math.max(...bins);
    const scale = 64 / peak;
    const bars = Array.from(bins, n => "V" + (64 - Math.min(64, n * scale)).toFixed(2) + "h1");
    lab.querySelector("#rice-histogram path").setAttribute("d", "M0 64" + bars.join("") + "V64Z");
    // Otsu's score for cutoff t sits on the boundary at t + 1, like the cutoff marker.
    const curve = cutoffs.score.map((s, t) => (t ? "L" : "M") + (t + 1) + " " + (64 - 64 * s).toFixed(2));
    byId("otsu-score").setAttribute("d", curve.join(""));
    const dark = bins[0] > peak, bright = bins[255] > peak;
    const note = dark && bright ? "The darkest and brightest bins are cut off at full height."
      : dark ? "The darkest bin is cut off at full height."
      : bright ? "The brightest bin is cut off at full height." : "";
    byId("histogram-note").textContent = note;
    byId("rice-histogram").setAttribute("aria-label", note ? histogramLabel + " " + note : histogramLabel);
    byId("iterative-trace").textContent = describeTrace(cutoffs);
    updateMask();
  }

  function describeTrace({ steps, score, iterative }) {
    const shown = steps.length > 8 ? [...steps.slice(0, 2), "…", ...steps.slice(-2)] : steps;
    const percent = 100 * score[iterative];
    const relative = percent >= 99.5 && percent < 100 ? ">99%" : Math.round(percent) + "%";
    return "Iterative steps: " + shown.join(" → ") + " (" + steps.length +
      (steps.length === 1 ? " estimate). " : " estimates). ") + "At " + iterative +
      ", Otsu’s score is " + relative + " of its best.";
  }

  function updateMask() {
    shareRequest++;
    share.hidden = true;
    status.textContent = "";
    if (method !== "manual") cutoff.value = cutoffs[method];
    const t = cutoff.valueAsNumber;
    buttons.forEach(button => button.setAttribute("aria-pressed", button.dataset.method === method));
    byId("cutoff-value").textContent = (method === "manual" ? "Manual · " : "") + t;
    // Bin t spans [t, t + 1] in the histogram, and only values above t are foreground.
    lab.style.setProperty("--cutoff", ((t + 1) / 256 * 100) + "%");
    lab.classList.toggle("show-errors", errors.checked);

    const data = result.data;
    let hits = 0, missed = 0, extra = 0;
    for (let i = 0; i < sample.values.length; i++) {
      const selected = sample.values[i] > t;
      const grain = field.truth[i] === 1;
      if (grain && selected) hits++;
      else if (grain) missed++;
      else if (selected) extra++;
      const j = 4 * i;
      if (errors.checked && grain !== selected) {
        // Blue for missed grain, orange for extra background.
        data[j] = grain ? 83 : 255;
        data[j + 1] = grain ? 167 : 152;
        data[j + 2] = grain ? 255 : 70;
      } else {
        data[j] = data[j + 1] = data[j + 2] = selected ? 250 : 21;
      }
      data[j + 3] = 255;
    }
    mask.putImageData(result, 0, 0);
    const overlap = 100 * hits / (hits + missed + extra);
    const score = overlap >= 99.95 && overlap < 100 ? ">99.9%" : overlap.toFixed(1) + "%";
    byId("mask-overlap").textContent = score;
    byId("mask-missed").textContent = count.format(missed);
    byId("mask-extra").textContent = count.format(extra);
    const summary = "Cutoff " + t + ". Overlap " + score + ". " + count.format(missed) +
      " missed pixels and " + count.format(extra) + " extra pixels.";
    byId("mask-summary").textContent = summary;
  }

  function loadSettings(params) {
    const light = params.get("light");
    const split = params.get("cutoff");
    gradient.value = /^\d{1,3}$/.test(light) && +light <= 100 ? light : gradient.defaultValue;
    correction.checked = params.get("correct") === "1";
    errors.checked = params.get("errors") !== "0";
    method = buttons.some(b => b.dataset.method === params.get("method")) ? params.get("method") : "otsu";
    if (/^\d{1,3}$/.test(split) && +split <= 255) {
      method = "manual";
      cutoff.value = split;
    }
    updateLighting();
  }

  buttons.forEach(button => button.addEventListener("click", () => {
    method = button.dataset.method;
    updateMask();
  }));
  cutoff.addEventListener("input", () => {
    method = "manual";
    updateMask();
  });
  gradient.addEventListener("input", updateLighting);
  correction.addEventListener("change", updateLighting);
  errors.addEventListener("change", updateMask);
  byId("reset-threshold").addEventListener("click", () => loadSettings(new URLSearchParams()));

  byId("share-threshold").addEventListener("click", async () => {
    const request = ++shareRequest;
    const url = new URL(document.querySelector('link[rel="canonical"]').href);
    url.searchParams.set("light", gradient.value);
    if (method === "manual") url.searchParams.set("cutoff", cutoff.value);
    else url.searchParams.set("method", method);
    if (correction.checked) url.searchParams.set("correct", "1");
    if (!errors.checked) url.searchParams.set("errors", "0");
    url.hash = lab.id;
    try {
      await navigator.clipboard.writeText(url.href);
      if (request !== shareRequest) return;
      share.hidden = true;
      status.textContent = "Link copied.";
    } catch {
      if (request !== shareRequest) return;
      const link = share.querySelector("input");
      share.hidden = false;
      link.value = url.href;
      link.focus();
      link.select();
      status.textContent = "Copy the selected link to share this view.";
    }
  });

  loadSettings(new URLSearchParams(location.search));
  lab.querySelector(".threshold-workspace").hidden = false;
  lab.querySelector(".threshold-actions").hidden = false;
  byId("threshold-fallback").hidden = true;
})();
