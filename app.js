"use strict";

const projectTools = document.querySelector(".project-tools");

if (projectTools) {
  const clean = text => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const projects = [...document.querySelectorAll(".project-card")].map(card => ({
    card,
    category: card.dataset.category,
    text: clean(card.textContent)
  }));

  const search = projectTools.querySelector("#project-query");
  const topic = projectTools.querySelector("#project-topic");
  const clear = projectTools.querySelector(".reset-filters");
  const status = projectTools.querySelector("#filter-status");
  const empty = document.querySelector(".empty-projects");

  for (const category of new Set(projects.map(project => project.category))) {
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

    status.textContent = count + " of " + projects.length + " projects";
    empty.hidden = count > 0;
    clear.disabled = !topic.value && search.value === "";
  }

  search.addEventListener("input", updateProjects);
  topic.addEventListener("change", updateProjects);
  clear.addEventListener("click", () => {
    search.value = "";
    topic.value = "";
    updateProjects();
    search.focus();
  });

  updateProjects();
  projectTools.hidden = false;
}
