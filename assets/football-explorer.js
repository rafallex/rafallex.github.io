(() => {
  const element = (id) => document.getElementById(`football-${id}`);
  const dashboard = element('dashboard');
  if (!dashboard || typeof footballRankings === 'undefined') return;

  const number = new Intl.NumberFormat('en-GB');
  const percent = new Intl.NumberFormat('en-GB', { style: 'percent', maximumFractionDigits: 2 });
  const names = new Intl.Collator('en-GB', { sensitivity: 'base' });
  const normalise = (value) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const maxCompare = 3;
  const pageSize = 12;
  const sorters = {
    score: (a, b) => b.score - a.score || b.passes - a.passes || names.compare(a.name, b.name),
    passes: (a, b) => b.passes - a.passes || b.score - a.score || names.compare(a.name, b.name),
    player: (a, b) => names.compare(a.name, b.name) || names.compare(a.club, b.club),
  };
  const leagues = footballRankings.map((league) => ({
    ...league,
    players: league.rows.map(([name, club, passes, score], index) => ({
      id: `${league.id}-${index + 1}`,
      competition: `${league.label} ${league.season}`,
      name,
      searchName: normalise(name),
      club,
      passes,
      score,
    })),
  }));
  const players = new Map(leagues.flatMap(({ players }) => players.map((player) => [player.id, player])));
  const options = Object.fromEntries(['league', 'club', 'query', 'minimum', 'sort'].map((id) => [id, element(id)]));
  const params = new URLSearchParams(location.search);
  const selected = new Set([...new Set(params.getAll('player'))].filter((id) => players.has(id)).slice(0, maxCompare));
  const viewComparison = element('view-comparison');
  const plot = element('plot');
  const readout = element('point-readout');
  const plotHint = readout.textContent;
  let points = [];
  let activePoint = null;
  let matches = [];
  let page = 0;
  let statusTimer = 0;

  function setOption(select, value, fallback) {
    select.value = Array.from(select.options).some((option) => option.value === value) ? value : fallback;
  }

  function currentLeague() {
    return leagues.find((league) => league.id === options.league.value);
  }

  function updateClubs(value = '') {
    const clubs = [...new Set(currentLeague().players.map((player) => player.club))].sort(names.compare);
    options.club.replaceChildren(new Option('All clubs', ''), ...clubs.map((club) => new Option(club, club)));
    setOption(options.club, value, '');
  }

  function tick(value) {
    const label = document.createElement('span');
    label.textContent = value;
    return label;
  }

  // A small league sample can leave only a few entries at the default minimum.
  function sparseHint() {
    const minimum = Number(options.minimum.value);
    if (minimum <= 1 || options.club.value || options.query.value.trim() || !matches.length || matches.length >= 5) return '';
    return `Only ${number.format(matches.length)} ${matches.length === 1 ? 'entry reaches' : 'entries reach'} ${number.format(minimum)} passes here; choose a lower minimum to see more. `;
  }

  function renderChart() {
    activePoint = null;
    points = [];
    readout.textContent = sparseHint() + plotHint;
    element('chart').hidden = !matches.length;
    element('plot-empty').hidden = Boolean(matches.length);
    if (!matches.length) {
      plot.replaceChildren();
      return;
    }

    const maxPasses = Math.max(...matches.map((player) => player.passes));
    const maxScore = Math.max(...matches.map((player) => player.score));
    const passInterval = maxPasses > 200 ? 100 : 10;
    const passAxisMax = Math.max(4 * passInterval, Math.ceil(maxPasses / (4 * passInterval)) * 4 * passInterval);
    const scoreAxisMax = Math.max(0.04, Math.ceil(maxScore / 0.04) * 0.04);
    element('y-ticks').replaceChildren(...Array.from({ length: 5 }, (_, i) => tick(percent.format(scoreAxisMax * (4 - i) / 4))));
    element('x-ticks').replaceChildren(...Array.from({ length: 5 }, (_, i) => tick(number.format(passAxisMax * i / 4))));

    points = matches.map((player) => {
      const marker = document.createElement('span');
      marker.className = 'football-marker';
      marker.dataset.player = player.id;
      const x = player.passes / passAxisMax;
      const y = player.score / scoreAxisMax;
      marker.style.setProperty('--point-x', `${x * 100}%`);
      marker.style.setProperty('--point-y', `${y * 100}%`);
      return { marker, player, x, y };
    });
    plot.replaceChildren(...points.map(point => point.marker));
    updateMarkers();
  }

  // The expanded tap areas overlap. Pick the closest centre in screen pixels
  // so a marker's order in the DOM never decides which player gets selected.
  function inspectPoint(event, position = event) {
    if (!event.target.closest('.football-marker')) return;
    const bounds = plot.getBoundingClientRect();
    const x = position.clientX - bounds.left - plot.clientLeft;
    const y = bounds.top + plot.clientHeight - position.clientY;
    const width = plot.clientWidth;
    const height = plot.clientHeight;
    let nearest;
    let shortest = Infinity;
    for (const point of points) {
      const distance = (point.x * width - x) ** 2 + (point.y * height - y) ** 2;
      if (distance < shortest) {
        nearest = point;
        shortest = distance;
      }
    }
    if (nearest !== activePoint) {
      activePoint?.marker.classList.remove('is-active');
      activePoint = nearest;
      nearest.marker.classList.add('is-active');
      const { name, club, passes, score } = nearest.player;
      readout.textContent = `${name}, ${club} · ${number.format(passes)} passes · ${percent.format(score)}`;
    }
    return nearest.player.id;
  }

  function updateMarkers() {
    for (const marker of element('plot').children) {
      marker.classList.toggle('is-selected', selected.has(marker.dataset.player));
    }
  }

  function updatePickButtons() {
    for (const button of element('rows').querySelectorAll('button[data-player]')) {
      const picked = selected.has(button.dataset.player);
      button.setAttribute('aria-pressed', String(picked));
      button.disabled = !picked && selected.size === maxCompare;
    }
  }

  function renderTable() {
    const first = page * pageSize;
    const rows = matches.slice(first, first + pageSize).map((player) => {
      const row = element('row-template').content.firstElementChild.cloneNode(true);
      const [identity, passes, score, action] = row.cells;
      identity.querySelector('.football-row-name').textContent = player.name;
      identity.querySelector('.football-row-club').textContent = player.club;
      passes.textContent = number.format(player.passes);
      score.textContent = percent.format(player.score);
      const button = action.querySelector('button');
      button.dataset.player = player.id;
      button.setAttribute('aria-label', `Compare ${player.name}, ${player.club}`);
      return row;
    });
    element('rows').replaceChildren(...rows);
    updatePickButtons();
    element('table').hidden = !matches.length;
    element('table-empty').hidden = Boolean(matches.length);

    element('pagination').hidden = matches.length <= pageSize;
    element('previous').disabled = page === 0;
    element('next').disabled = first + pageSize >= matches.length;
    element('page').textContent = `${number.format(first + 1)}–${number.format(first + rows.length)} of ${number.format(matches.length)}`;
  }

  function compareCard(player) {
    const card = document.createElement('li');
    card.className = 'football-comparison';
    const head = document.createElement('div');
    head.className = 'football-comparison-top';
    const name = document.createElement('strong');
    name.textContent = player.name;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'football-link-button';
    remove.textContent = 'Remove';
    remove.dataset.player = player.id;
    remove.setAttribute('aria-label', `Remove ${player.name}, ${player.club} from comparison`);
    head.append(name, remove);

    const context = document.createElement('p');
    context.textContent = `${player.club} · ${player.competition}`;
    const score = document.createElement('p');
    score.className = 'football-comparison-score';
    const value = document.createElement('strong');
    value.textContent = percent.format(player.score);
    score.append(value, ` · ${number.format(player.passes)} passes`);
    const meter = document.createElement('meter');
    meter.max = 1;
    meter.value = player.score;
    meter.setAttribute('aria-hidden', 'true');
    card.append(head, context, score, meter);
    return card;
  }

  function renderComparison() {
    element('comparisons').replaceChildren(...Array.from(selected, (id) => compareCard(players.get(id))));
    element('compare-empty').hidden = Boolean(selected.size);
    element('clear').hidden = !selected.size;
    viewComparison.hidden = !selected.size;
    viewComparison.textContent = `View comparison (${selected.size})`;
    const count = selected.size ? `${selected.size} of ${maxCompare} selected.` : '';
    const limit = selected.size === maxCompare ? ' Remove a player to add another.' : '';
    element('compare-status').textContent = count + limit;
    updatePickButtons();
    updateMarkers();
  }

  let shareRequest = 0;

  function hideShareLink() {
    shareRequest += 1;
    element('share-fallback').hidden = true;
    element('share-status').textContent = '';
  }

  function togglePlayer(id) {
    if (selected.has(id)) selected.delete(id);
    else if (selected.size < maxCompare) selected.add(id);
    hideShareLink();
    renderComparison();
  }

  function writeStatus(season, entries) {
    clearTimeout(statusTimer);
    if (element('season').textContent !== season) element('season').textContent = season;
    element('entry-status').textContent = entries;
  }

  function renderResults(event) {
    const league = currentLeague();
    const query = normalise(options.query.value);
    const minimum = Number(options.minimum.value);
    matches = league.players.filter((player) => (
      player.passes >= minimum &&
      (!options.club.value || player.club === options.club.value) &&
      player.searchName.includes(query)
    )).sort(sorters[options.sort.value]);

    const passes = matches.reduce((total, player) => total + player.passes, 0);
    const summedScores = matches.reduce((total, player) => total + player.passes * player.score, 0);
    const season = `${league.label} · ${league.season}`;
    const entries = `. ${number.format(matches.length)} matching ${matches.length === 1 ? 'entry' : 'entries'}.`;
    if (event?.type === 'input') {
      clearTimeout(statusTimer);
      statusTimer = setTimeout(() => writeStatus(season, entries), 400);
    } else {
      writeStatus(season, entries);
    }
    element('entry-count').textContent = number.format(matches.length);
    element('pass-count').textContent = number.format(passes);
    element('weighted-score').textContent = passes ? percent.format(summedScores / passes) : '–';
    element('source').href = league.source;
    page = 0;
    hideShareLink();
    renderChart();
    renderTable();
  }

  function turnPage(direction, button, otherButton) {
    page += direction;
    renderTable();
    if (button.disabled) otherButton.focus();
  }

  element('previous').addEventListener('click', () => turnPage(-1, element('previous'), element('next')));
  element('next').addEventListener('click', () => turnPage(1, element('next'), element('previous')));
  options.league.addEventListener('change', () => {
    updateClubs();
    renderResults();
  });
  // Mobile browsers may move the click towards a nearby tap target.
  // Keep the original coordinates, but wait for a click so scrolling is safe.
  let touchStart;
  plot.addEventListener('pointerdown', (event) => {
    touchStart = event.pointerType === 'touch' ? { clientX: event.clientX, clientY: event.clientY } : undefined;
  });
  plot.addEventListener('pointercancel', () => { touchStart = undefined; });
  plot.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') inspectPoint(event);
  });
  plot.addEventListener('click', (event) => {
    const id = inspectPoint(event, touchStart);
    touchStart = undefined;
    if (id) togglePlayer(id);
  });
  for (const id of ['club', 'minimum', 'sort']) options[id].addEventListener('change', () => renderResults());
  options.query.addEventListener('input', renderResults);
  element('reset').addEventListener('click', () => {
    options.league.value = leagues[0].id;
    options.query.value = '';
    options.minimum.value = '150';
    options.sort.value = 'score';
    updateClubs();
    renderResults();
  });
  element('rows').addEventListener('click', (event) => {
    const id = event.target.closest('button[data-player]')?.dataset.player;
    if (id) togglePlayer(id);
  });
  element('comparisons').addEventListener('click', (event) => {
    const id = event.target.closest('button[data-player]')?.dataset.player;
    if (!id) return;
    selected.delete(id);
    hideShareLink();
    renderComparison();
    const next = element('comparisons').querySelector('button') ||
      element('rows').querySelector(`button[data-player="${id}"]`) || options.query;
    next.focus();
  });
  element('clear').addEventListener('click', () => {
    selected.clear();
    hideShareLink();
    renderComparison();
    (element('rows').querySelector('button') || options.query).focus();
  });
  element('share').addEventListener('click', async () => {
    hideShareLink();
    const request = shareRequest;
    const url = new URL(location.protocol === 'file:'
      ? document.querySelector('link[rel="canonical"]').href
      : location.href);
    url.search = '';
    url.hash = 'pass-danger-explorer';
    for (const [key, input] of Object.entries(options)) {
      if (input.value) url.searchParams.set(key, input.value);
    }
    for (const id of selected) url.searchParams.append('player', id);

    try {
      await navigator.clipboard.writeText(url.href);
      if (request !== shareRequest) return;
      element('share-status').textContent = 'View link copied.';
    } catch {
      if (request !== shareRequest) return;
      const field = element('share-url');
      field.value = url.href;
      element('share-fallback').hidden = false;
      field.focus();
      field.select();
      element('share-status').textContent = 'Copy the selected link to share this view.';
    }
  });

  options.league.replaceChildren(...leagues.map(({ id, label }) => new Option(label, id)));
  setOption(options.league, params.get('league'), leagues[0].id);
  updateClubs(params.get('club'));
  options.query.value = params.get('query')?.slice(0, 80) || '';
  setOption(options.minimum, params.get('minimum'), '150');
  setOption(options.sort, params.get('sort'), 'score');
  renderComparison();
  renderResults();
  element('fallback').hidden = true;
  dashboard.hidden = false;
})();
