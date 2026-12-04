"use strict";

const projectTools = document.querySelector(".project-tools");

if (projectTools) {
  const clean = text => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const projects = [...document.querySelectorAll(".project-card")].map(card => ({
    card,
    category: card.dataset.category,
    text: clean([...card.querySelectorAll(".project-topic, .project-summary h3, .project-summary > p, .project-stack li")]
      .map(detail => detail.textContent.trim()).join(" "))
  }));
  const categories = new Set(projects.map(project => project.category));

  const search = projectTools.querySelector("#project-query");
  const topic = projectTools.querySelector("#project-topic");
  const clear = projectTools.querySelector(".reset-filters");
  const status = projectTools.querySelector("#filter-status");
  const empty = document.querySelector(".empty-projects");
  const canUpdateUrl = ["http:", "https:"].includes(window.location.protocol);

  for (const category of categories) {
    topic.add(new Option(category, category));
  }

  function updateProjects() {
    const terms = clean(search.value).match(/\S+/g) ?? [];
    let count = 0;

    for (const project of projects) {
      const match = (!topic.value || project.category === topic.value) &&
        terms.every(term => project.text.includes(term));
      project.card.hidden = !match;
      if (match) count += 1;
    }

    const countText = `${count} of ${projects.length} projects`;
    if (status.textContent !== countText) status.textContent = countText;
    empty.hidden = count > 0;
    clear.disabled = !topic.value && search.value === "";
  }

  function restoreFilters() {
    const params = new URLSearchParams(window.location.search);
    const category = params.get("topic");
    search.value = params.get("q") ?? "";
    topic.value = categories.has(category) ? category : "";
    updateProjects();
  }

  function applyFilters() {
    updateProjects();
    if (!canUpdateUrl) return;

    const url = new URL(window.location.href);
    const query = search.value.trim();
    for (const [name, value] of [["q", query], ["topic", topic.value]]) {
      if (value) {
        if (url.searchParams.get(name) !== value) url.searchParams.set(name, value);
      } else if (url.searchParams.has(name)) {
        url.searchParams.delete(name);
      }
    }

    if (query || topic.value) url.hash = "projects";

    if (url.href !== window.location.href) {
      window.history.replaceState(window.history.state, "", url.href);
    }
  }

  search.addEventListener("input", applyFilters);
  topic.addEventListener("change", applyFilters);
  clear.addEventListener("click", () => {
    search.value = "";
    topic.value = "";
    applyFilters();
    search.focus();
  });
  if (canUpdateUrl) {
    window.addEventListener("popstate", restoreFilters);
    window.addEventListener("pageshow", event => {
      if (event.persisted) restoreFilters();
    });
  }

  restoreFilters();
  projectTools.hidden = false;
}
