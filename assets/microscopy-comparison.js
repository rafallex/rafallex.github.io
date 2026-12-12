(() => {
  const element = (id) => document.getElementById(`micro-${id}`);
  const app = element('runs-app');
  if (!app || typeof microscopyRuns === 'undefined') return;

  const runs = new Map(microscopyRuns.map((run) => [run.id, run]));
  const first = element('first-run');
  const second = element('second-run');
  const presets = app.querySelectorAll('.micro-preset');
  const params = new URLSearchParams(location.search);
  const choices = () => microscopyRuns.map(({ id, label }) => new Option(`${id} · ${label}`, id));
  first.replaceChildren(...choices());
  second.replaceChildren(...choices());
  first.value = runs.has(params.get('first')) ? params.get('first') : 'v19';
  second.value = runs.has(params.get('second')) ? params.get('second') : 'v46';

  function makeCard(run) {
    const card = element('run-template').content.firstElementChild.cloneNode(true);
    for (const field of ['label', 'trainingData', 'targets', 'change', 'note']) {
      card.querySelector(`[data-run="${field}"]`).textContent = run[field];
    }
    card.querySelector('[data-run="version"]').textContent = run.id;
    card.querySelector('[data-run="auc"]').textContent = run.auc.toFixed(4);
    const notebook = card.querySelector('[data-run="notebook"]');
    notebook.href = run.notebook;
    notebook.textContent = `Open ${run.id} notebook`;
    return card;
  }

  function renderComparison(updateAddress = true) {
    const left = runs.get(first.value);
    const right = runs.get(second.value);
    const value = element('delta-value');
    element('share-field').hidden = true;
    element('share-status').textContent = '';
    if (updateAddress && (location.protocol === 'http:' || location.protocol === 'https:')) {
      const url = new URL(location.href);
      url.searchParams.set('first', left.id);
      url.searchParams.set('second', right.id);
      if (url.href !== location.href) history.replaceState(history.state, '', url.href);
    }
    const sameRun = left.id === right.id;
    element('swap').disabled = sameRun;
    element('share').disabled = sameRun;
    if (sameRun) {
      value.textContent = '–';
      value.parentElement.dataset.direction = 'same';
      element('delta-label').textContent = 'Choose two different runs to compare';
      element('run-cards').replaceChildren(makeCard(left));
      for (const preset of presets) preset.setAttribute('aria-pressed', 'false');
      return;
    }
    const delta = Number((right.auc - left.auc).toFixed(4));
    const sign = delta < 0 ? '−' : delta > 0 ? '+' : '';
    value.textContent = `${sign}${Math.abs(delta).toFixed(4)}`;
    value.parentElement.dataset.direction = delta < 0 ? 'negative' : delta > 0 ? 'positive' : 'same';
    element('delta-label').textContent = `Public ROC AUC difference, ${right.id} minus ${left.id}`;
    element('run-cards').replaceChildren(makeCard(left), makeCard(right));
    for (const preset of presets) {
      const current = preset.dataset.runFirst === left.id && preset.dataset.runSecond === right.id;
      preset.setAttribute('aria-pressed', String(current));
    }
  }

  first.addEventListener('change', () => renderComparison());
  second.addEventListener('change', () => renderComparison());
  for (const preset of presets) {
    preset.addEventListener('click', () => {
      first.value = preset.dataset.runFirst;
      second.value = preset.dataset.runSecond;
      renderComparison();
    });
  }
  element('swap').addEventListener('click', () => {
    const previousFirst = first.value;
    first.value = second.value;
    second.value = previousFirst;
    renderComparison();
  });
  element('share').addEventListener('click', async () => {
    const url = new URL(location.protocol === 'file:'
      ? document.querySelector('link[rel="canonical"]').href
      : location.href);
    url.search = new URLSearchParams({ first: first.value, second: second.value }).toString();
    url.hash = 'microscopy-runs';

    const shareField = element('share-field');
    const field = element('share-url');
    field.value = url.href;
    shareField.hidden = false;
    const isCurrentLink = () => !shareField.hidden && field.value === url.href;
    try {
      await navigator.clipboard.writeText(url.href);
      if (isCurrentLink()) element('share-status').textContent = 'Comparison link copied.';
    } catch {
      if (!isCurrentLink()) return;
      field.focus();
      field.select();
      element('share-status').textContent = 'Copy the selected link to share this comparison.';
    }
  });

  renderComparison(params.has('first') || params.has('second'));
  element('runs-fallback').hidden = true;
  app.hidden = false;
})();
