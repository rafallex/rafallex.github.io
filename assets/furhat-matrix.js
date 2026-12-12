(() => {
  const table = document.getElementById("expression-matrix");
  const modes = document.getElementById("matrix-modes");
  const detail = document.querySelector(".matrix-detail");
  const compare = document.getElementById("matrix-compare");
  const rows = [...table.tBodies[0].rows];
  const columns = [...table.tHead.rows[1].cells].slice(1);
  const labels = columns.map(header => header.textContent);
  // Read the original counts once, before enhancing the static table.
  const counts = rows.map(row => [...row.cells].slice(1).map(cell => Number(cell.textContent)));
  const rowTotals = counts.map(row => row.reduce((sum, value) => sum + value, 0));
  const columnTotals = columns.map((_, col) => counts.reduce((sum, row) => sum + row[col], 0));
  const number = new Intl.NumberFormat("en-GB");
  const percent = (count, total) => `${(100 * count / total).toFixed(1)}%`;
  const directions = {
    ArrowUp: [-1, 0],
    ArrowDown: [1, 0],
    ArrowLeft: [0, -1],
    ArrowRight: [0, 1]
  };
  let selectedRow = labels.indexOf("Sad");
  let selectedColumn = labels.indexOf("Happy");

  const cells = rows.map((row, r) => columns.map((_, c) => {
    const cell = row.cells[c + 1];
    const button = document.createElement("button");
    button.type = "button";
    button.addEventListener("click", () => select(r, c));
    button.addEventListener("keydown", event => {
      const direction = directions[event.key];
      if (!direction || event.altKey || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      const nextRow = r + direction[0];
      const nextColumn = c + direction[1];
      const next = cells[nextRow]?.[nextColumn];
      if (next) {
        select(nextRow, nextColumn);
        next.focus();
      }
    });
    cell.replaceChildren(button);
    return button;
  }));

  function showValues() {
    const mode = modes.querySelector("input:checked").value;
    const units = mode === "count" ? "image counts" : `${mode} percentages`;
    table.caption.textContent = `Confusion matrix for 2,154 test images (${units})`;
    const share = (r, c) => counts[r][c] / (mode === "column" ? columnTotals[c] : rowTotals[r]);
    // Errors are shaded relative to the largest error in this view, so the rare ones stay visible.
    const largestError = Math.max(...counts.flatMap((row, r) => row.map((_, c) => r === c ? 0 : share(r, c))));
    cells.forEach((row, r) => row.forEach((button, c) => {
      const count = counts[r][c];
      const total = mode === "column" ? columnTotals[c] : rowTotals[r];
      const value = mode === "count" ? number.format(count) : percent(count, total);
      const description = mode === "count" ? `${value} images` : `${value} of the ${mode}`;
      button.textContent = value;
      const cellShare = share(r, c);
      button.parentElement.style.setProperty("--cell-share", cellShare.toFixed(3));
      button.parentElement.style.setProperty("--cell-fill", (r === c ? cellShare : cellShare / largestError).toFixed(3));
      button.setAttribute("aria-label", `Labelled ${labels[r]}, predicted ${labels[c]}, ${description}`);
    }));
  }

  function showRatio(axis, label, count, total) {
    document.getElementById(`matrix-${axis}-label`).textContent = label;
    const value = document.getElementById(`matrix-${axis}-value`);
    const figure = document.createElement("strong");
    figure.textContent = percent(count, total);
    value.replaceChildren(figure, `${number.format(count)} of ${number.format(total)}`);
    value.style.setProperty("--share", `${100 * count / total}%`);
  }

  function select(r, c) {
    selectedRow = r;
    selectedColumn = c;
    const count = counts[r][c];
    const actual = labels[r].toLowerCase();
    const predicted = labels[c].toLowerCase();
    const correct = r === c;
    cells.forEach((row, i) => {
      rows[i].cells[0].classList.toggle("selected-axis", i === r);
      columns[i].classList.toggle("selected-axis", i === c);
      row.forEach((button, j) => {
        const selected = i === r && j === c;
        button.tabIndex = selected ? 0 : -1;
        button.setAttribute("aria-pressed", String(selected));
      });
    });

    document.getElementById("matrix-pair").textContent = `${labels[r]} → ${labels[c]}`;
    document.getElementById("matrix-summary").textContent = correct
      ? `The model identified ${number.format(count)} images labelled ${actual}. It missed ${rowTotals[r] - count} and incorrectly assigned this label to ${columnTotals[c] - count} others.`
      : `The model predicted ${predicted} for ${number.format(count)} images labelled ${actual}.`;
    showRatio("row", correct ? `Recall for ${actual}` : `Share of images labelled ${actual}`, count, rowTotals[r]);
    showRatio("column", correct ? `Precision for ${actual}` : `Share of ${predicted} predictions`, count, columnTotals[c]);
    compare.textContent = correct ? "Show most common error" : `Compare ${labels[c]} → ${labels[r]}`;
  }

  compare.addEventListener("click", () => {
    if (selectedRow !== selectedColumn) {
      select(selectedColumn, selectedRow);
      return;
    }
    const misses = counts[selectedRow].map((count, c) => c === selectedRow ? 0 : count);
    select(selectedRow, misses.indexOf(Math.max(...misses)));
  });
  modes.addEventListener("change", showValues);
  showValues();
  select(selectedRow, selectedColumn);
  modes.hidden = false;
  detail.hidden = false;
  document.getElementById("matrix-help").hidden = false;
  table.setAttribute("aria-describedby", "matrix-help");
})();
