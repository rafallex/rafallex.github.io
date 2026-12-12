"use strict";

// Marks the "On this page" link for the section being read. The links work without this script.
const caseToc = document.querySelector(".case-toc");

if (caseToc) {
  const masthead = document.querySelector(".masthead");
  const sections = [...caseToc.querySelectorAll('a[href^="#"]')].map(link => ({
    link,
    target: document.getElementById(link.hash.slice(1))
  })).filter(({ target }) => target);
  let currentLink = null;
  let updatePending = false;

  function updateSection() {
    updatePending = false;
    const readingLine = (masthead ? masthead.getBoundingClientRect().bottom : 0) + 28;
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
    nextLink?.setAttribute("aria-current", "true");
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
