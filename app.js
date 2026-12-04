"use strict";

const tools = document.querySelector(".project-tools");

if (tools) {
  const clean = text => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const projects = [...document.querySelectorAll(".project-card")].map(card => ({
    card,
    category: card.dataset.category,
    text: clean(card.textContent)
  }));
  const topics = ["All", ...new Set(projects.map(project => project.category))];
  const search = tools.querySelector("#project-query");
  const filters = tools.querySelector(".filters");
  const clear = tools.querySelector(".reset-filters");
  const status = tools.querySelector("#filter-status");
  const empty = document.querySelector(".empty-projects");
  let topic = "All";

  function updateProjects() {
    const terms = clean(search.value).trim().split(/\s+/).filter(Boolean);
    let count = 0;
    for (const project of projects) {
      const match = (topic === "All" || project.category === topic) &&
        terms.every(term => project.text.includes(term));
      project.card.hidden = !match;
      if (match) count += 1;
    }
    for (const button of filters.children) {
      button.setAttribute("aria-pressed", String(button.textContent === topic));
    }
    status.textContent = `${count} of ${projects.length} projects`;
    empty.hidden = count > 0;
    clear.disabled = topic === "All" && search.value === "";
  }

  for (const name of topics) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.addEventListener("click", () => {
      topic = name;
      updateProjects();
    });
    filters.append(button);
  }

  search.addEventListener("input", updateProjects);
  clear.addEventListener("click", () => {
    search.value = "";
    topic = "All";
    updateProjects();
    search.focus();
  });

  tools.hidden = false;
  updateProjects();
}

const channels = [...document.querySelectorAll("[data-channel]")];
const images = [...document.querySelectorAll("[data-image]")];
for (const button of channels) {
  button.addEventListener("click", () => {
    for (const channel of channels) {
      channel.setAttribute("aria-pressed", String(channel === button));
    }
    for (const image of images) {
      image.hidden = image.dataset.image !== button.dataset.channel;
    }
  });
}