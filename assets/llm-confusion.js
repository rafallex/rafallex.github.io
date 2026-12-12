(() => {
  const wrap = document.getElementById('confusion-tables');
  if (!wrap) return;
  const tables = [...wrap.querySelectorAll('table[data-prompt]')];
  if (tables.length < 2) return;

  const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

  // Read the counts from the table cells and shade each cell by its share of the row.
  const readCounts = (table) => [...table.tBodies[0].rows].map((row) => {
    const cells = [...row.cells].filter((cell) => cell.tagName === 'TD');
    const values = cells.map((cell) => Number(cell.textContent.replace(/[^0-9]/g, '')));
    const total = values.reduce((sum, value) => sum + value, 0);
    cells.forEach((cell, index) => {
      cell.style.setProperty('--cell-share', total ? (values[index] / total).toFixed(3) : '0');
    });
    return { yes: values[0], no: values[1], total };
  });

  const counts = new Map(tables.map((table) => [table, readCounts(table)]));

  const controls = document.createElement('div');
  controls.className = 'confusion-toggle';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Prompt shown in the table');

  const summary = document.createElement('p');
  summary.className = 'confusion-summary';
  summary.setAttribute('aria-live', 'polite');

  const buttons = tables.map((table) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = table.dataset.prompt;
    button.addEventListener('click', () => show(table));
    controls.append(button);
    return button;
  });

  function show(active) {
    tables.forEach((table, index) => {
      const current = table === active;
      table.hidden = !current;
      buttons[index].setAttribute('aria-pressed', String(current));
    });
    const [higher, lower] = counts.get(active);
    summary.textContent =
      `Caught ${higher.yes} of ${higher.total} higher-income profiles (${percent(higher.yes, higher.total)}%); ` +
      `${lower.no} of ${lower.total} lower-income profiles answered no (${percent(lower.no, lower.total)}%).`;
  }

  wrap.classList.add('is-interactive');
  wrap.before(controls);
  wrap.after(summary);
  show(tables[0]);
})();
