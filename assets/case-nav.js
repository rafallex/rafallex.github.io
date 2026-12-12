"use strict";

// Marks the "On this page" link for the section being read, in every copy of the list
// (the aside copy on wide screens, the inline copy below the hero on phones).
// The links work without this script.
(() => {
  const tocs = [...document.querySelectorAll(".case-toc")];
  if (!tocs.length) return;

  const masthead = document.querySelector(".masthead");
  // Section order comes from the first copy; every copy lists the same targets.
  const sections = [...tocs[0].querySelectorAll('a[href^="#"]')].map(link => ({
    hash: link.hash,
    target: document.getElementById(link.hash.slice(1))
  })).filter(({ target }) => target);
  const linksFor = hash => tocs.flatMap(toc =>
    [...toc.querySelectorAll('a[href^="#"]')].filter(link => link.hash === hash)
  );
  let currentHash = null;
  let updatePending = false;

  function updateSection() {
    updatePending = false;
    const readingLine = (masthead ? masthead.getBoundingClientRect().bottom : 0) + 28;
    const atBottom = window.scrollY > 0 &&
      Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight;
    let current = sections.findLast(({ target }) => target.getBoundingClientRect().top <= readingLine);
    if (atBottom) {
      // Short sections can be visible at the bottom without reaching the reading line.
      const requested = sections.find(({ hash, target }) =>
        hash === window.location.hash && target.getBoundingClientRect().top >= 0
      );
      current = requested ?? sections.at(-1);
    }
    const nextHash = current?.hash ?? null;

    if (nextHash === currentHash) return;
    if (currentHash) linksFor(currentHash).forEach(link => link.removeAttribute("aria-current"));
    if (nextHash) linksFor(nextHash).forEach(link => link.setAttribute("aria-current", "true"));
    currentHash = nextHash;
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
})();
