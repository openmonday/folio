/* "On this page": heading outline with scroll-spy. */
import { el } from "../dom.js";
import { headingText } from "./markdown.js";

let spy = null;

export function buildToc(prose, scroller) {
  spy?.disconnect();
  const heads = [...prose.querySelectorAll("h2, h3")];
  if (heads.length < 2) return null;
  const links = new Map();
  const list = el("ul", {}, heads.map((h) => {
    const a = el("a", { href: `#${h.id}`, class: `toc-link toc-${h.tagName.toLowerCase()}`, title: headingText(h) }, [headingText(h)]);
    a.addEventListener("click", (ev) => {
      ev.preventDefault();
      h.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    });
    links.set(h, a);
    return el("li", {}, [a]);
  }));

  const visible = new Set();
  spy = new IntersectionObserver((entries) => {
    for (const e of entries) (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target));
    const current = heads.find((h) => visible.has(h)) || [...heads].reverse().find((h) => h.getBoundingClientRect().top < 120) || heads[0];
    for (const [h, a] of links) a.classList.toggle("is-current", h === current);
  }, { root: scroller, rootMargin: "-72px 0px -65% 0px", threshold: 0 });
  heads.forEach((h) => spy.observe(h));
  return el("nav", { class: "toc", "aria-label": "On this page" }, [el("span", { class: "label" }, ["On this page"]), list]);
}
