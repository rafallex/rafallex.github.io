"use strict";

(() => {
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
  const workSection = document.getElementById("work");

  if (projectList && workSection) {
    const LIMIT = 3;
    const cards = new Map(
      [...projectList.querySelectorAll(".project-card[data-id]")].map(card => [card.dataset.id, card])
    );
    const status = document.getElementById("filter-status");
    const archiveHeading = document.getElementById("projects-title");
    const canonical = document.querySelector('link[rel="canonical"]')?.href ?? "https://rafallex.github.io/";
    const contactEmail = document.querySelector("#contact a[href^='mailto:']");
    const contactGitHub = document.querySelector("#contact a[href='https://github.com/rafallex']");
    const canUpdateUrl = ["http:", "https:"].includes(window.location.protocol);
    let pins = [];
    let section = null;
    let statusTimer = 0;
    let previousStatus = "";

    function readPins() {
      const value = new URLSearchParams(window.location.search).get("shortlist") ?? "";
      const ids = [];
      for (const id of value.split(",").map(part => part.trim())) {
        if (cards.has(id) && !ids.includes(id)) ids.push(id);
        if (ids.length === LIMIT) break;
      }
      return ids;
    }

    function shortlistQuery(params) {
      // Ids are plain slugs, so the list is written with literal commas.
      const rest = params.toString().replace(/%2C/gi, ",");
      const list = pins.length ? `shortlist=${pins.join(",")}` : "";
      const query = [list, rest].filter(Boolean).join("&");
      return query ? `?${query}` : "";
    }

    function writeUrl() {
      if (!canUpdateUrl) return;
      const url = new URL(window.location.href);
      if (!pins.length && !url.searchParams.has("shortlist")) return;
      url.searchParams.delete("shortlist");
      url.search = shortlistQuery(url.searchParams);
      if (url.href !== window.location.href) {
        window.history.replaceState(window.history.state, "", url.href);
      }
    }

    function announce(message) {
      if (!status) return;
      // A second refusal within 4 s must not treat the first message as the text to restore.
      if (!statusTimer) previousStatus = status.textContent;
      const previous = previousStatus;
      window.clearTimeout(statusTimer);
      status.textContent = message;
      statusTimer = window.setTimeout(() => {
        statusTimer = 0;
        if (status.textContent === message) status.textContent = previous;
      }, 4000);
    }

    function makeLink(href, text) {
      const link = document.createElement("a");
      link.href = href;
      link.textContent = text;
      return link;
    }

    function buildSection() {
      const element = document.createElement("section");
      element.className = "section frame shortlist";
      element.id = "shortlist";
      element.setAttribute("aria-labelledby", "shortlist-title");

      const heading = document.createElement("h2");
      heading.id = "shortlist-title";
      heading.tabIndex = -1;
      heading.textContent = "Shortlist";

      const list = document.createElement("div");
      list.className = "project-list shortlist-list";

      const actions = document.createElement("div");
      actions.className = "shortlist-actions";
      actions.append(makeLink("cv.html", "View CV"));
      if (contactEmail) actions.append(makeLink(contactEmail.getAttribute("href"), "Email"));
      if (contactGitHub) actions.append(makeLink(contactGitHub.getAttribute("href"), "GitHub"));

      const copy = document.createElement("button");
      copy.type = "button";
      copy.textContent = "Copy link";
      const clear = document.createElement("button");
      clear.type = "button";
      clear.textContent = "Clear";
      actions.append(copy, clear);

      const fallback = document.createElement("div");
      fallback.className = "shortlist-share";
      fallback.hidden = true;
      const label = document.createElement("label");
      label.textContent = "Shortlist link";
      const field = document.createElement("input");
      field.type = "text";
      field.readOnly = true;
      label.append(field);
      fallback.append(label);

      const copyStatus = document.createElement("p");
      copyStatus.className = "shortlist-status";
      copyStatus.setAttribute("role", "status");

      copy.addEventListener("click", async () => {
        fallback.hidden = true;
        copyStatus.textContent = "";
        const url = new URL(canonical);
        url.search = shortlistQuery(new URLSearchParams());
        url.hash = "";
        try {
          await navigator.clipboard.writeText(url.href);
          copyStatus.textContent = "Shortlist link copied.";
        } catch {
          field.value = url.href;
          fallback.hidden = false;
          field.focus();
          field.select();
          copyStatus.textContent = "Copy the selected link to share this shortlist.";
        }
      });
      clear.addEventListener("click", () => {
        pins = [];
        update();
        if (archiveHeading) {
          archiveHeading.tabIndex = -1;
          archiveHeading.focus();
        }
      });

      element.append(heading, list, actions, fallback, copyStatus);
      return element;
    }

    function renderSection() {
      if (!pins.length) {
        section?.remove();
        section = null;
        return;
      }
      if (!section) {
        section = buildSection();
        workSection.before(section);
      }
      section.querySelector(".shortlist-list").replaceChildren(...pins.map(id => {
        const clone = cards.get(id).cloneNode(true);
        clone.hidden = false;
        clone.querySelector(".pin-toggle")?.remove();
        return clone;
      }));
    }

    function updateButtons() {
      for (const [id, card] of cards) {
        const button = card.querySelector(".pin-toggle");
        const pinned = pins.includes(id);
        button.setAttribute("aria-pressed", String(pinned));
        button.textContent = pinned ? "Pinned" : "Pin";
      }
    }

    function update() {
      updateButtons();
      renderSection();
      writeUrl();
    }

    for (const [id, card] of cards) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pin-toggle";
      const title = card.querySelector("h3")?.textContent.trim() ?? id;
      button.setAttribute("aria-label", `Pin ${title} to the shortlist`);
      button.addEventListener("click", () => {
        if (pins.includes(id)) {
          pins = pins.filter(pin => pin !== id);
        } else if (pins.length >= LIMIT) {
          announce("Shortlist holds three projects");
          return;
        } else {
          pins = [...pins, id];
        }
        update();
      });
      card.querySelector(".project-links")?.append(button);
    }

    pins = readPins();
    update();
    if (section) {
      // Otherwise a reload restores the old scroll position after this jump.
      if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
      const heading = section.querySelector("h2");
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }
})();
