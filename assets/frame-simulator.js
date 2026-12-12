(() => {
  const element = (id) => document.getElementById(`frame-lab-${id}`);
  const app = element('app');
  if (!app || typeof frameSimulatorModel === 'undefined' || typeof drawSimulatorFrame === 'undefined') return;

  const { scenarios, windowSize, simulate } = frameSimulatorModel;
  const filters = ['fixed', 'adaptive'];
  const controls = Object.fromEntries(['route', 'budget', 'weight', 'scrub'].map((id) => [id, element(id)]));
  const percent = new Intl.NumberFormat('en-GB', { style: 'percent' });
  let scenario = scenarios[0];
  let activeFrame = 0;
  let results;
  let tiles = [];
  let playback = null;
  let shareRequest = 0;
  let comparisonStatus = '';
  let statusTimer = null;
  let urlTimer = null;
  let urlReady = false;
  const urlKeys = ['route', 'budget', 'coverage', 'frame'];
  const canWriteUrl = location.protocol === 'http:' || location.protocol === 'https:';

  function makeTile(frame) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'frame-lab-tile';
    button.dataset.frame = String(frame.id);

    const preview = document.createElement('canvas');
    preview.width = 120;
    preview.height = 66;
    preview.setAttribute('aria-hidden', 'true');
    drawSimulatorFrame(preview, frame);

    const meta = document.createElement('span');
    meta.className = 'frame-lab-tile-meta';
    meta.setAttribute('aria-hidden', 'true');
    const number = document.createElement('span');
    number.textContent = frame.id + 1;
    const marks = document.createElement('span');
    marks.className = 'frame-lab-tile-marks';
    const indicators = filters.map((filter) => {
      const marker = document.createElement('span');
      marker.className = `frame-lab-mark frame-lab-mark-${filter}`;
      return marker;
    });
    marks.append(...indicators);
    meta.append(number, marks);
    button.append(preview, meta);
    return { button, indicators };
  }

  function drawTimeline() {
    tiles = scenario.frames.map(makeTile);
    const windows = [];
    for (let first = 0; first < tiles.length; first += windowSize) {
      const group = document.createElement('div');
      group.className = 'frame-lab-window';
      const hasChange = first === scenario.shiftIndex;
      group.classList.toggle('is-change-window', hasChange);
      const label = document.createElement('p');
      label.className = 'frame-lab-window-label';
      label.textContent = `Frames ${first + 1}–${first + windowSize}${hasChange ? ' · Conditions change' : ''}`;
      const strip = document.createElement('div');
      strip.className = 'frame-lab-strip';
      strip.append(...tiles.slice(first, first + windowSize).map(({ button }) => button));
      group.append(label, strip);
      windows.push(group);
    }
    element('windows').replaceChildren(...windows);
  }

  function updateTimeline() {
    tiles.forEach(({ button, indicators }, id) => {
      const fixed = results.fixed.picked.has(id);
      const adaptive = results.adaptive.picked.has(id);
      indicators[0].classList.toggle('is-kept', fixed);
      indicators[1].classList.toggle('is-kept', adaptive);
      button.setAttribute('aria-label', `Frame ${id + 1}, ${scenario.frames[id].condition}. Fixed ${fixed ? 'keeps' : 'skips'}, adaptive ${adaptive ? 'keeps' : 'skips'}.`);
    });
  }

  function selectFrame(id) {
    activeFrame = Math.max(0, Math.min(scenario.frames.length - 1, id));
    const current = scenario.frames[activeFrame];
    const afterChange = activeFrame >= scenario.shiftIndex;
    const phase = element('phase');
    phase.textContent = afterChange ? scenario.afterLabel : scenario.beforeLabel;
    phase.classList.toggle('is-after-change', afterChange);
    element('condition').textContent = current.condition;
    element('position').textContent = `Frame ${activeFrame + 1} of ${scenario.frames.length}`;
    element('coverage-score').textContent = current.coverage.toFixed(2);
    element('novelty-score').textContent = current.novelty.toFixed(2);
    controls.scrub.value = activeFrame + 1;
    controls.scrub.setAttribute('aria-valuetext', `Frame ${activeFrame + 1} of ${scenario.frames.length}, ${current.condition}`);
    element('prev').setAttribute('aria-disabled', String(activeFrame === 0));
    element('next').setAttribute('aria-disabled', String(activeFrame === scenario.frames.length - 1));
    drawSimulatorFrame(element('camera'), current);

    for (const filter of filters) {
      const result = results[filter];
      const decision = element(`${filter}-decision`);
      const kept = result.picked.has(activeFrame);
      decision.textContent = kept ? 'Kept' : 'Skipped';
      decision.classList.toggle('is-kept', kept);
      element(`${filter}-score`).textContent =
        `${result.scores[activeFrame].toFixed(2)} score · ${percent.format(result.coverageByFrame[activeFrame])} coverage weight`;
    }

    tiles.forEach(({ button }, index) => {
      const selected = index === activeFrame;
      button.tabIndex = selected ? 0 : -1;
      button.setAttribute('aria-pressed', String(selected));
    });
  }

  function announceComparison() {
    window.clearTimeout(statusTimer);
    statusTimer = null;
    element('comparison-status').textContent = comparisonStatus;
  }

  function updateComparison(deferStatus = false) {
    for (const filter of filters) {
      const selected = [...results[filter].picked].map((id) => scenario.frames[id]);
      const novelty = selected.reduce((total, frame) => total + frame.novelty, 0) / selected.length;
      element(`${filter}-total`).textContent = `${selected.length} / ${scenario.frames.length}`;
      element(`${filter}-types`).textContent = new Set(selected.map((frame) => frame.condition)).size;
      element(`${filter}-novelty`).textContent = novelty.toFixed(2);
      const after = selected.filter((frame) => frame.id >= scenario.shiftIndex);
      const afterNovelty = after.reduce((sum, frame) => sum + frame.novelty, 0) / (after.length || 1);
      element(`${filter}-after`).textContent = after.length
        ? `${after.length} kept, mean novelty ${afterNovelty.toFixed(2)}`
        : '–';
    }
    const total = results.fixed.picked.size;
    const shared = [...results.fixed.picked].filter((id) => results.adaptive.picked.has(id)).length;
    const fixedAfter = [...results.fixed.picked].filter((id) => id >= scenario.shiftIndex);
    const adaptiveAfter = [...results.adaptive.picked].filter((id) => id >= scenario.shiftIndex);
    const sharedAfter = fixedAfter.filter((id) => results.adaptive.picked.has(id)).length;
    const afterStatus = fixedAfter.length === adaptiveAfter.length
      ? `After the change, the filters share ${sharedAfter} of their ${fixedAfter.length} saved frames.`
      : `After the change, the filters share ${sharedAfter} saved frames (fixed keeps ${fixedAfter.length}, adaptive keeps ${adaptiveAfter.length}).`;
    comparisonStatus = shared === total
      ? `The filters keep the same ${total} frames at this setting.`
      : `The filters share ${shared} of their ${total} saved frames. ${afterStatus}`;
    if (!deferStatus) {
      announceComparison();
      return;
    }
    window.clearTimeout(statusTimer);
    statusTimer = window.setTimeout(announceComparison, 400);
  }

  function scoreRoute(previewChange = false, deferStatus = false) {
    const budget = Number(controls.budget.value);
    const weight = Number(controls.weight.value) / 100;
    element('budget-value').value = `${budget} / ${scenario.frames.length}`;
    element('weight-value').value = percent.format(weight);
    element('novelty-value').textContent = `${percent.format(1 - weight)} novelty`;
    controls.budget.setAttribute('aria-valuetext', `Keep ${budget} of ${scenario.frames.length} frames`);
    controls.weight.setAttribute('aria-valuetext', `${percent.format(weight)} coverage, ${percent.format(1 - weight)} novelty`);
    results = simulate(scenario.id, budget, weight);
    updateTimeline();
    updateComparison(deferStatus);
    if (previewChange) {
      const differingFrame = scenario.frames.find(({ id }) =>
        id >= scenario.shiftIndex && results.fixed.picked.has(id) !== results.adaptive.picked.has(id)
      );
      selectFrame(differingFrame?.id ?? scenario.shiftIndex);
    } else {
      selectFrame(activeFrame);
    }
  }

  function setupParams() {
    return {
      route: scenario.id,
      budget: controls.budget.value,
      coverage: controls.weight.value,
      frame: String(activeFrame + 1),
    };
  }

  function syncUrl({ clear = false, debounce = false } = {}) {
    if (!urlReady || !canWriteUrl) return;
    window.clearTimeout(urlTimer);
    urlTimer = null;
    if (debounce) {
      urlTimer = window.setTimeout(() => syncUrl({ clear }), 300);
      return;
    }
    const url = new URL(location.href);
    const values = setupParams();
    for (const key of urlKeys) {
      if (clear) url.searchParams.delete(key);
      else url.searchParams.set(key, values[key]);
    }
    if (url.href !== location.href) history.replaceState(history.state, '', url.href);
  }

  function stopPlayback() {
    const wasPlaying = playback !== null;
    window.clearInterval(playback);
    playback = null;
    element('play').textContent = 'Play';
    if (wasPlaying) syncUrl();
  }

  function chooseFrame(id) {
    stopPlayback();
    clearShareFeedback();
    selectFrame(id);
    syncUrl();
  }

  function stepFrame(direction) {
    const next = activeFrame + direction;
    if (next < 0 || next >= scenario.frames.length) return;
    chooseFrame(next);
    const current = scenario.frames[activeFrame];
    const fixed = results.fixed.picked.has(activeFrame) ? 'keeps' : 'skips';
    const adaptive = results.adaptive.picked.has(activeFrame) ? 'keeps' : 'skips';
    element('announcement').textContent =
      `Frame ${activeFrame + 1} of ${scenario.frames.length}, ${current.condition}. Fixed ${fixed}, adaptive ${adaptive}.`;
  }

  function rangeParam(raw, input) {
    if (!/^\d+$/.test(raw ?? '')) return undefined;
    const value = Number(raw);
    const min = Number(input.min);
    const max = Number(input.max);
    const step = Number(input.step || 1);
    if (value >= min && value <= max && (value - min) % step === 0) return value;
  }

  function openRoute(sharedFrame) {
    stopPlayback();
    clearShareFeedback();
    scenario = scenarios.find(({ id }) => id === controls.route.value);
    controls.scrub.max = scenario.frames.length;
    const frame = rangeParam(sharedFrame, controls.scrub);
    if (frame !== undefined) activeFrame = frame - 1;
    element('route-description').textContent = scenario.description;
    drawTimeline();
    scoreRoute(frame === undefined);
    syncUrl();
  }

  function clearShareFeedback() {
    shareRequest += 1;
    element('share-fallback').hidden = true;
    element('share-status').textContent = '';
  }

  async function copySetupLink() {
    clearShareFeedback();
    const request = shareRequest;
    const frame = activeFrame + 1;
    if (canWriteUrl) syncUrl();
    const url = new URL(canWriteUrl ? location.href : document.querySelector('link[rel="canonical"]').href);
    url.search = new URLSearchParams(setupParams()).toString();
    url.hash = 'frame-simulator';

    let copied = true;
    try {
      await navigator.clipboard.writeText(url.href);
    } catch {
      copied = false;
    }

    if (request !== shareRequest) return;
    if (copied) {
      element('share-status').textContent = `Setup link for frame ${frame} copied.`;
      return;
    }

    const field = element('share-url');
    field.value = url.href;
    element('share-fallback').hidden = false;
    field.focus();
    field.select();
    element('share-status').textContent = `Copy the selected link to share frame ${frame} and its settings.`;
  }

  const params = new URLSearchParams(location.search);
  controls.route.replaceChildren(...scenarios.map(({ id, label }) => new Option(label, id)));
  controls.route.value = scenarios.find(({ id }) => id === params.get('route'))?.id ?? scenarios[0].id;
  controls.budget.value = rangeParam(params.get('budget'), controls.budget) ?? controls.budget.defaultValue;
  controls.weight.value = rangeParam(params.get('coverage'), controls.weight) ?? controls.weight.defaultValue;
  controls.route.addEventListener('change', () => openRoute());
  for (const id of ['budget-value', 'weight-value']) element(id).setAttribute('aria-hidden', 'true');
  for (const control of [controls.budget, controls.weight]) {
    control.addEventListener('input', () => {
      clearShareFeedback();
      scoreRoute(false, true);
      syncUrl({ debounce: true });
    });
  }
  controls.scrub.addEventListener('input', () => chooseFrame(Number(controls.scrub.value) - 1));
  element('prev').addEventListener('click', () => stepFrame(-1));
  element('next').addEventListener('click', () => stepFrame(1));
  element('share').addEventListener('click', copySetupLink);
  element('play').addEventListener('click', () => {
    if (playback !== null) {
      stopPlayback();
      return;
    }
    clearShareFeedback();
    if (activeFrame === scenario.frames.length - 1) selectFrame(0);
    element('play').textContent = 'Pause';
    playback = window.setInterval(() => {
      selectFrame(activeFrame + 1);
      if (activeFrame === scenario.frames.length - 1) stopPlayback();
    }, 650);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopPlayback();
  });

  element('windows').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-frame]');
    if (button) chooseFrame(Number(button.dataset.frame));
  });
  element('windows').addEventListener('keydown', (event) => {
    if (!event.target.matches('button[data-frame]')) return;
    const shifts = { ArrowLeft: -1, ArrowRight: 1 };
    const destinations = { Home: 0, End: scenario.frames.length - 1 };
    const next = Object.hasOwn(shifts, event.key)
      ? Number(event.target.dataset.frame) + shifts[event.key]
      : destinations[event.key];
    if (typeof next !== 'number') return;
    event.preventDefault();
    chooseFrame(next);
    tiles[activeFrame].button.focus();
  });
  element('reset').addEventListener('click', () => {
    controls.route.value = scenarios[0].id;
    controls.budget.value = controls.budget.defaultValue;
    controls.weight.value = controls.weight.defaultValue;
    openRoute();
    syncUrl({ clear: true });
  });

  openRoute(params.get('frame'));
  urlReady = true;
  element('fallback').hidden = true;
  app.hidden = false;
})();
