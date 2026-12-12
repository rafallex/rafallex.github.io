"use strict";

const sectionNav = document.querySelector("[data-section-nav]");

if (sectionNav) {
  const masthead = sectionNav.closest(".masthead");
  const sections = [...sectionNav.querySelectorAll('a[href^="#"]')].map(link => ({
    link,
    target: document.getElementById(link.hash.slice(1))
  })).filter(({ target }) => target);
  let currentLink = null;
  let updatePending = false;

  function updateSection() {
    updatePending = false;
    const readingLine = masthead.getBoundingClientRect().bottom + 28;
    const atBottom = window.scrollY > 0 &&
      Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight;
    let current = sections.findLast(({ target }) => target.getBoundingClientRect().top <= readingLine);
    if (atBottom) {
      // Short sections can be visible at the bottom without reaching the reading line.
      const requested = sections.find(({ link, target }) =>
        link.hash === window.location.hash && target.getBoundingClientRect().top >= 0
      );
      current = requested ?? sections.at(-1);
    }
    const nextLink = current?.link ?? null;

    if (nextLink === currentLink) return;
    currentLink?.removeAttribute("aria-current");
    nextLink?.setAttribute("aria-current", "location");
    currentLink = nextLink;
  }

  function scheduleSectionUpdate() {
    if (updatePending) return;
    updatePending = true;
    window.requestAnimationFrame(updateSection);
  }

  window.addEventListener("scroll", scheduleSectionUpdate, { passive: true });
  window.addEventListener("resize", scheduleSectionUpdate);
  window.addEventListener("hashchange", scheduleSectionUpdate);
  window.addEventListener("pageshow", scheduleSectionUpdate);
  scheduleSectionUpdate();
}

const projectTools = document.querySelector(".project-tools");

if (projectTools) {
  const clean = text => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
    .replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  // Short terms match the start of a word, so "ai" does not hit "trained".
  const matchTerm = (project, term) =>
    term.length >= 4 ? project.text.includes(term) : project.words.some(word => word.startsWith(term));
  const projects = [...document.querySelectorAll(".project-card")].map(card => {
    const demo = card.querySelector("a[data-demo]");
    const details = [...card.querySelectorAll(".project-topic, .project-summary h3, .project-summary > p, .project-stack li")]
      .map(detail => detail.textContent.trim());
    if (demo) details.push("interactive demo", demo.textContent.trim());
    if (card.dataset.category === "ML") details.push("machine learning");
    if (card.dataset.category === "Vision") details.push("computer vision");
    const text = clean(details.join(" "));
    return {
      card,
      category: card.dataset.category,
      hasCaseStudy: card.querySelector("a[data-case-study]") !== null,
      hasDemo: demo !== null,
      text,
      words: text.split(" ")
    };
  });
  const categories = new Set(projects.map(project => project.category));

  const search = projectTools.querySelector("#project-query");
  const topic = projectTools.querySelector("#project-topic");
  const caseStudy = projectTools.querySelector("#case-study-only");
  const demo = projectTools.querySelector("#demo-only");
  const clear = projectTools.querySelector(".reset-filters");
  const view = document.querySelector(".project-view");
  const status = view.querySelector("#filter-status");
  const compact = view.querySelector(".compact-toggle");
  const list = document.getElementById("project-list");
  const empty = document.querySelector(".empty-projects");
  const canUpdateUrl = ["http:", "https:"].includes(window.location.protocol);

  for (const category of categories) {
    topic.add(new Option(category, category));
  }

  function updateProjects() {
    const terms = clean(search.value).replace(/\bml\b/g, "machine learning").match(/\S+/g) ?? [];
    const counts = new Map();
    let count = 0;

    for (const project of projects) {
      const eligible = (!caseStudy.checked || project.hasCaseStudy) &&
        (!demo.checked || project.hasDemo) &&
        terms.every(term => matchTerm(project, term));
      if (eligible) {
        counts.set(project.category, (counts.get(project.category) ?? 0) + 1);
        counts.set("", (counts.get("") ?? 0) + 1);
      }
      const match = eligible && (!topic.value || project.category === topic.value);
      project.card.hidden = !match;
      if (match) count += 1;
    }

    for (const option of topic.options) {
      option.text = `${option.value || "All topics"} (${counts.get(option.value) ?? 0})`;
    }

    const countText = `${count} of ${projects.length} projects`;
    if (status.textContent !== countText) status.textContent = countText;
    empty.hidden = count > 0;
    clear.disabled = !topic.value && !caseStudy.checked && !demo.checked && search.value === "";
  }

  function restoreFilters() {
    const params = new URLSearchParams(window.location.search);
    const category = params.get("topic");
    search.value = params.get("q") ?? "";
    topic.value = categories.has(category) ? category : "";
    caseStudy.checked = params.get("case-study") === "1";
    demo.checked = params.get("demo") === "1";
    updateProjects();
  }

  function applyFilters() {
    updateProjects();
    if (!canUpdateUrl) return;

    const url = new URL(window.location.href);
    const query = search.value.trim();
    const filters = [
      ["q", query],
      ["topic", topic.value],
      ["case-study", caseStudy.checked ? "1" : ""],
      ["demo", demo.checked ? "1" : ""]
    ];
    for (const [name, value] of filters) {
      if (value) {
        if (url.searchParams.get(name) !== value) url.searchParams.set(name, value);
      } else if (url.searchParams.has(name)) {
        url.searchParams.delete(name);
      }
    }

    if (filters.some(([, value]) => value)) url.hash = "projects";

    if (url.href !== window.location.href) {
      window.history.replaceState(window.history.state, "", url.href);
    }
  }

  search.addEventListener("input", applyFilters);
  compact.addEventListener("click", () => {
    const enabled = list.classList.toggle("compact");
    compact.setAttribute("aria-pressed", String(enabled));
  });
  topic.addEventListener("change", applyFilters);
  caseStudy.addEventListener("change", applyFilters);
  demo.addEventListener("change", applyFilters);
  clear.addEventListener("click", () => {
    search.value = "";
    topic.value = "";
    caseStudy.checked = false;
    demo.checked = false;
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
  view.hidden = false;
}
