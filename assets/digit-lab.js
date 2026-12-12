(() => {
  "use strict";

  const lab = document.getElementById("digit-lab");
  const pad = document.getElementById("digit-pad");
  const ink = pad.getContext("2d", { willReadFrequently: true });
  const input = document.getElementById("digit-input");
  const thumbnail = input.getContext("2d", { willReadFrequently: true });
  const prediction = document.getElementById("digit-prediction");
  const announcement = document.getElementById("digit-announcement");
  const undo = document.getElementById("digit-undo");
  const clear = document.getElementById("digit-clear");
  const example = document.getElementById("digit-example");
  const cover = document.getElementById("digit-cover");
  const findChange = document.getElementById("digit-find-change");
  const changeNote = document.getElementById("digit-change");
  const exampleLabel = document.getElementById("digit-example-label");
  const amount = document.getElementById("digit-amount");
  const maps = document.getElementById("digit-maps");
  const scores = document.getElementById("digit-scores");
  const filters = digitWeights.conv1Bias.map(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 13;
    maps.append(canvas);
    return canvas.getContext("2d");
  });
  const rows = digitWeights.outputBias.map((_, digit) => {
    const row = document.createElement("li");
    const bar = document.createElement("span");
    const score = document.createElement("span");
    row.append(String(digit), bar, score);
    scores.append(row);
    return { row, bar, score };
  });

  // Hand-drawn examples go through the same pipeline as pointer strokes.
  const examples = [
    { digit: 8, path: "M182 153 C80 108 118 46 184 56 C263 68 209 132 153 169 C43 240 119 310 201 272 C275 236 210 167 182 153" },
    { digit: 2, path: "M91 111 C126 29 240 43 219 123 Q209 159 84 268 Q155 256 254 259" },
    { digit: 4, path: "M146 54 L78 200 L254 189 M207 93 L180 281" },
    { digit: 7, path: "M85 74 Q150 65 254 61 Q174 176 135 276" },
    { digit: 3, path: "M109 87 C222 20 279 84 141 154 C291 132 221 321 85 252" },
    { digit: 6, path: "M216 48 C149 77 63 219 121 265 C188 311 266 217 217 172 Q178 135 107 209" }
  ];
  let nextExample = 0;
  // Set by "Find where it changes"; cleared by any other edit.
  let changeMessage = "";
  let showingExample = false;
  let pointer = null;
  let frame = 0;
  let announced = "";
  // Button that should hand focus to "Next example" if render() disables it.
  let focusSource = null;
  const strokes = [];
  ink.lineWidth = 28;
  ink.lineCap = ink.lineJoin = "round";
  ink.strokeStyle = "white";

  // Scale the longer dimension to 20 pixels, then centre the ink by mass.
  function prepareInput() {
    thumbnail.clearRect(0, 0, 28, 28);
    const size = pad.width;
    const rgba = ink.getImageData(0, 0, size, size).data;
    let left = size, top = size, right = 0, bottom = 0;
    let mass = 0, momentX = 0, momentY = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const alpha = rgba[(y * size + x) * 4 + 3];
        if (!alpha) continue;
        left = Math.min(left, x);
        right = Math.max(right, x + 1);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y + 1);
        mass += alpha;
        momentX += (x + 0.5) * alpha;
        momentY += (y + 0.5) * alpha;
      }
    }
    if (!mass) return null;
    const scale = 20 / Math.max(right - left, bottom - top);
    const width = (right - left) * scale;
    const height = (bottom - top) * scale;
    const x = Math.max(0, Math.min(28 - width, 14 - (momentX / mass - left) * scale));
    const y = Math.max(0, Math.min(28 - height, 14 - (momentY / mass - top) * scale));
    thumbnail.imageSmoothingQuality = "high";
    thumbnail.drawImage(pad, left, top, right - left, bottom - top, x, y, width, height);
    // Apply the occlusion after centring so the visible part cannot shift or grow.
    if (cover.valueAsNumber > 0) {
      const cutoff = size * (1 - cover.valueAsNumber / 100);
      const firstHiddenRow = Math.round(y + (cutoff - top) * scale);
      thumbnail.clearRect(0, Math.max(0, firstHiddenRow), 28, 28);
    }
    const pixels = thumbnail.getImageData(0, 0, 28, 28).data;
    const values = new Float32Array(28 * 28);
    for (let i = 0; i < values.length; i++) values[i] = pixels[4 * i + 3] / 255;
    return values.some(value => value > 0) ? values : null;
  }

  function showMaps(values) {
    const maximum = values ? Math.max(...values) : 0;
    filters.forEach((context, index) => {
      const image = context.createImageData(13, 13);
      if (maximum > 0) {
        for (let i = 0; i < 169; i++) {
          const level = Math.round(255 * values[index * 169 + i] / maximum);
          image.data.fill(level, 4 * i, 4 * i + 3);
          image.data[4 * i + 3] = 255;
        }
      }
      context.putImageData(image, 0, 0);
    });
  }

  function render() {
    frame = 0;
    amount.textContent = `${cover.value}%`;
    cover.setAttribute("aria-valuetext", `${cover.value}% covered`);
    pad.parentElement.style.setProperty("--covered", amount.textContent);
    ink.clearRect(0, 0, pad.width, pad.height);
    for (const stroke of strokes) ink.stroke(stroke);
    const pixels = prepareInput();
    const result = pixels && classifyDigit(pixels);
    const label = result ? `Prediction: ${result.prediction}` : "Prediction: –";
    if (prediction.value !== label) prediction.value = label;
    // Announce only settled predictions, not every frame of a stroke.
    if (changeMessage) {
      announced = label;
      announcement.textContent = changeMessage;
    } else if (pointer === null && label !== announced) {
      announced = label;
      announcement.textContent = label;
    }
    changeNote.textContent = changeMessage;
    changeNote.hidden = !changeMessage;
    exampleLabel.hidden = !showingExample;
    showMaps(result?.maps);
    rows.forEach(({ row, bar, score }, index) => {
      const percent = result ? result.scores[index] * 100 : 0;
      row.classList.toggle("winner", result?.prediction === index);
      bar.style.setProperty("--score", `${percent.toFixed(1)}%`);
      score.textContent = result ? formatScore(percent) : "–";
    });
    clear.disabled = strokes.length === 0;
    cover.disabled = strokes.length === 0;
    findChange.disabled = strokes.length === 0;
    undo.disabled = showingExample || strokes.length === 0;
    if (focusSource?.disabled) example.focus();
    focusSource = null;
  }

  function formatScore(percent) {
    if (percent < 0.1) return "<0.1%";
    if (percent > 99.9) return ">99.9%";
    return `${percent.toFixed(1)}%`;
  }

  function update() {
    changeMessage = "";
    if (!frame) frame = requestAnimationFrame(render);
  }

  // Classify the current strokes at every cover level without drawing the results.
  function findWhereItChanges() {
    const original = cover.value;
    ink.clearRect(0, 0, pad.width, pad.height);
    for (const stroke of strokes) ink.stroke(stroke);
    const predictionAt = level => {
      cover.value = String(level);
      const pixels = prepareInput();
      return pixels ? classifyDigit(pixels).prediction : null;
    };
    const start = predictionAt(0);
    let message = "";
    let found = null;
    for (let level = 1; start !== null && level <= 100; level++) {
      const next = predictionAt(level);
      if (next === null) break;
      if (next !== start) {
        found = level;
        message = `Prediction changes from ${start} to ${next} at ${level}% covered.`;
        break;
      }
    }
    if (start !== null && found === null) message = `The prediction stays ${start} until the digit is fully covered.`;
    cover.value = found === null ? original : String(found);
    update();
    changeMessage = message;
  }

  function addPoint(event, first) {
    const box = pad.getBoundingClientRect();
    const x = (event.clientX - box.left) * pad.width / box.width;
    const y = (event.clientY - box.top) * pad.height / box.height;
    const path = strokes.at(-1);
    if (first) path.moveTo(x, y);
    path.lineTo(x, y);
    update();
  }

  // Keep the drawing gesture from swallowing the next tap on a control.
  pad.addEventListener("touchstart", event => event.preventDefault(), { passive: false });
  pad.addEventListener("pointerdown", event => {
    if (pointer !== null || event.button !== 0 || !event.isPrimary) return;
    pointer = event.pointerId;
    pad.setPointerCapture(pointer);
    if (showingExample) {
      strokes.length = 0;
      cover.value = "0";
    }
    showingExample = false;
    strokes.push(new Path2D());
    addPoint(event, true);
  });
  pad.addEventListener("pointermove", event => {
    if (event.pointerId === pointer) addPoint(event, false);
  });
  pad.addEventListener("pointerup", event => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    addPoint(event, false);
  });
  function endStroke(event) {
    if (event.pointerId !== pointer) return;
    pointer = null;
    update();
  }
  pad.addEventListener("pointercancel", endStroke);
  pad.addEventListener("lostpointercapture", endStroke);
  undo.addEventListener("click", () => {
    focusSource = document.activeElement === undo ? undo : null;
    pointer = null;
    strokes.pop();
    if (!strokes.length) cover.value = "0";
    update();
  });
  clear.addEventListener("click", () => {
    focusSource = document.activeElement === clear ? clear : null;
    pointer = null;
    showingExample = false;
    strokes.length = 0;
    cover.value = "0";
    update();
  });
  function loadExample() {
    pointer = null;
    showingExample = true;
    cover.value = "0";
    strokes.length = 0;
    const { digit, path } = examples[nextExample];
    strokes.push(new Path2D(path));
    exampleLabel.textContent = `Example ${nextExample + 1} of ${examples.length}, drawn as ${digit === 8 ? "an" : "a"} ${digit}`;
    nextExample = (nextExample + 1) % examples.length;
    update();
  }
  example.addEventListener("click", loadExample);
  cover.addEventListener("input", update);
  findChange.addEventListener("click", findWhereItChanges);
  loadExample();
  lab.querySelector(".digit-workspace").hidden = false;
  document.getElementById("digit-fallback").hidden = true;
})();
