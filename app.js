"use strict";

(() => {
  const viewer = document.querySelector(".specimen-viewer");
  if (viewer) {
    const slider = viewer.querySelector(".specimen-slider");
    const modes = viewer.querySelector(".specimen-controls");
    function showSplit() {
      const percent = slider.valueAsNumber;
      viewer.style.setProperty("--split", `${percent}%`);
      slider.setAttribute("aria-valuetext", `${percent}% brightfield, ${100 - percent}% fluorescence`);
      slider.hidden = modes.querySelector(":checked").value !== "split";
    }
    slider.addEventListener("input", showSplit);
    modes.addEventListener("change", showSplit);
    window.addEventListener("pageshow", showSplit);
    showSplit();
  }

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
    const projects = [...document.querySelectorAll("#project-list .project-card")].map(card => {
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

      // Keep the shortlist's commas readable after searchParams re-encodes the query.
      url.search = url.search.replace(/%2C/gi, ",");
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

  const projectList = document.getElementById("project-list");
  const shortlist = document.getElementById("shortlist");

  if (projectList && shortlist) {
    const limit = 3;
    const cards = new Map(
      [...projectList.querySelectorAll(".project-card[data-id]")].map(card => [card.dataset.id, card])
    );
    const archive = document.getElementById("projects");
    const bar = archive.querySelector(".shortlist-bar");
    const count = bar.querySelector(".pin-count");
    const list = shortlist.querySelector(".shortlist-list");
    const fallback = shortlist.querySelector(".shortlist-share");
    const field = fallback.querySelector("input");
    const copyStatus = shortlist.querySelector(".shortlist-status");
    const canonical = document.querySelector('link[rel="canonical"]').href;
    const canUpdateUrl = ["http:", "https:"].includes(location.protocol);
    let pins = [];
    let copyRequest = 0;
    let copyTimer;

    function readPins() {
      const value = new URLSearchParams(location.search).get("shortlist") ?? "";
      const ids = value.split(",").map(id => id.trim()).filter(id => cards.has(id));
      return [...new Set(ids)].slice(0, limit);
    }

    function updateUrl() {
      if (!canUpdateUrl) return;
      const url = new URL(location.href);
      if (pins.length) url.searchParams.set("shortlist", pins.join(","));
      else url.searchParams.delete("shortlist");
      url.search = url.search.replace(/%2C/gi, ",");
      if (!pins.length && url.hash === "#shortlist") url.hash = "projects";
      if (url.href !== location.href) history.replaceState(history.state, "", url.href);
    }

    const pinSummary = () => `${pins.length} of ${limit} pinned`;

    function resetCopy() {
      copyRequest++;
      clearTimeout(copyTimer);
      fallback.hidden = true;
      field.value = "";
      copyStatus.textContent = "";
      count.textContent = pinSummary();
    }

    async function copyLink(event) {
      resetCopy();
      const request = copyRequest;
      const fromBar = bar.contains(event.currentTarget);
      const url = new URL(canonical);
      url.search = `shortlist=${pins.join(",")}`;
      url.hash = "shortlist";
      try {
        await navigator.clipboard.writeText(url.href);
        if (request !== copyRequest) return;
        const feedback = fromBar ? count : copyStatus;
        feedback.textContent = "Link copied";
        copyTimer = setTimeout(resetCopy, 3000);
      } catch {
        if (request !== copyRequest) return;
        field.value = url.href;
        fallback.hidden = false;
        copyStatus.textContent = "Copy the selected link to share this shortlist.";
        field.focus();
        field.select();
      }
    }

    function render() {
      resetCopy();
      shortlist.hidden = bar.hidden = !pins.length;
      for (const [id, card] of cards) {
        const button = card.querySelector(".pin-toggle");
        const pinned = pins.includes(id);
        button.setAttribute("aria-pressed", String(pinned));
        button.textContent = pinned ? "Pinned" : "Pin";
        button.disabled = !pinned && pins.length === limit;
      }

      list.replaceChildren(...pins.map(id => {
        const clone = cards.get(id).cloneNode(true);
        clone.hidden = false;
        const remove = clone.querySelector(".pin-toggle");
        remove.removeAttribute("aria-pressed");
        remove.textContent = "Remove";
        remove.setAttribute("aria-label", `Remove ${clone.querySelector("h3").textContent} from shortlist`);
        return clone;
      }));
    }

    function showArchive() {
      const heading = document.getElementById("projects-title");
      heading.tabIndex = -1;
      heading.focus();
    }

    for (const [id, card] of cards) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pin-toggle";
      button.setAttribute("aria-label", `Pin ${card.querySelector("h3").textContent} to the shortlist`);
      button.addEventListener("click", () => {
        // Adding the shortlist above the archive should not move the clicked row.
        const top = card.getBoundingClientRect().top;
        pins = pins.includes(id) ? pins.filter(pin => pin !== id) : [...pins, id];
        render();
        updateUrl();
        window.scrollBy({ top: card.getBoundingClientRect().top - top, behavior: "instant" });
      });
      card.querySelector(".project-links").append(button);
    }

    list.addEventListener("click", event => {
      const button = event.target.closest(".pin-toggle");
      if (!button) return;
      const index = pins.indexOf(button.closest(".project-card").dataset.id);
      pins.splice(index, 1);
      render();
      updateUrl();
      if (pins.length) list.querySelectorAll(".pin-toggle")[Math.min(index, pins.length - 1)].focus();
      else showArchive();
    });

    document.querySelectorAll(".copy-shortlist").forEach(button => button.addEventListener("click", copyLink));
    shortlist.querySelector(".clear-shortlist").addEventListener("click", () => {
      pins = [];
      render();
      updateUrl();
      showArchive();
    });

    pins = readPins();
    render();
    if (canUpdateUrl) {
      window.addEventListener("popstate", () => {
        const restored = readPins();
        if (restored.join() === pins.join()) return;
        pins = restored;
        render();
      });
    }
    // Older shared links had no fragment. Respect explicit destinations such as #projects.
    if (pins.length && !location.hash) {
      shortlist.focus({ preventScroll: true });
      shortlist.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }
})();
