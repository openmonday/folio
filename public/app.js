/* Browser entry: load the model, route, render, and follow live changes. */
import { S } from "./js/state.js";
import { api } from "./js/api.js";
import { announceFinished, connectEvents, setLiveState } from "./js/live.js";
import { href, parseHash } from "./js/router.js";
import { lensGroups, viewFor, viewsOfLens } from "./js/model.js";
import { renderArticle } from "./js/article/index.js";
import { mountPalette } from "./js/ui/shortcuts.js";
import { mountRail, renderRail } from "./js/ui/rail.js";
import { mountTopbar, renderTabs, setBrand } from "./js/ui/topbar.js";
import { empty } from "./js/ui/components.js";
import { renderCollection } from "./js/views/collection.js";
import { renderGallery } from "./js/views/gallery.js";
import { renderOverview } from "./js/views/overview.js";
import { renderViewPage } from "./js/views/view.js";
import { clamp, debounce, storage, store } from "./js/util.js";

const $ = (id) => document.getElementById(id);
const main = $("main");
const page = $("page");
const viewport = $("viewport");

const narrow = matchMedia("(max-width: 900px)");
let renderSeq = 0;
let cleanupPage = null;

/** Turn a parsed route into one that exists in the current model. */
function resolve(route) {
  if (route.name === "lens") {
    const views = viewsOfLens(route.lens);
    if (!views.length) return { name: "overview" };
    if (views.length === 1) return { name: "view", lens: route.lens, slug: views[0].slug, node: null, mode: null, redirect: true };
  }
  if (route.name === "view" && !viewFor(route.lens, route.slug)) {
    return viewsOfLens(route.lens).length ? { name: "lens", lens: route.lens } : { name: "overview" };
  }
  return route;
}

async function loadDoc(path) {
  try {
    return await api(`/api/doc?path=${encodeURIComponent(path)}`);
  } catch {
    return { path, md: "", meta: {}, mtime: 0, error: true };
  }
}

async function render({ keepScroll = false, reloadDoc = true } = {}) {
  const seq = ++renderSeq;
  const route = resolve(parseHash());
  if (route.redirect) history.replaceState(null, "", href.view({ lens: route.lens, slug: route.slug }));
  const top = main.scrollTop;
  // Selecting a node stays on the same view: keep the reader where they are.
  const prev = S.route;
  if (route.name === "view" && prev?.name === "view" && prev.lens === route.lens && prev.slug === route.slug) keepScroll = true;
  S.route = route;
  const sameDoc = route.name === "doc" && S.doc?.path === route.path;

  if (route.name === "doc") {
    if (!sameDoc || reloadDoc) {
      const next = await loadDoc(route.path);
      if (seq !== renderSeq) return;
      S.doc = { ...next, path: route.path };
    }
  } else {
    S.doc = null;
  }

  cleanupPage?.();
  cleanupPage = null;

  renderTabs();
  renderRail();
  switch (route.name) {
    case "doc": {
      const cleanup = await renderArticle(page, main);
      if (seq === renderSeq) cleanupPage = cleanup;
      break;
    }
    case "view": cleanupPage = renderViewPage(page, viewFor(route.lens, route.slug), route); break;
    case "lens": renderCollection(page, lensGroups().find((g) => g.lens === route.lens)); break;
    case "gallery": await renderGallery(page); break;
    default: renderOverview(page);
  }
  if (seq !== renderSeq) return;
  main.scrollTop = keepScroll ? top : 0;
  if (!keepScroll) (page.querySelector(".detail-head button") || main).focus({ preventScroll: true });
}

const signature = (m) => JSON.stringify([m.tree, m.views, m.docs, m.pins, m.diagnostics]);

async function refresh() {
  let next;
  try {
    next = await api("/api/model");
    setLiveState("up");
  } catch {
    setLiveState("down");
    return;
  }
  const prev = S.model;
  const changed = !prev || signature(prev) !== signature(next);
  S.model = next;
  announceFinished(prev, next);
  const route = parseHash();
  if (changed || route.name === "doc") await render({ keepScroll: true });
}

function mountRailSplit() {
  const split = $("rail-split");
  const range = () => [220, Math.min(560, Math.round(window.innerWidth * 0.45))];
  const set = (w, persist = true) => {
    const px = Math.round(clamp(w, ...range()));
    viewport.style.setProperty("--rail", `${px}px`);
    split.setAttribute("aria-valuenow", String(px));
    if (persist) store("unfold.rail", String(px));
  };
  const saved = Number(storage("unfold.rail")) || 0;
  if (saved) set(saved, false);
  let drag = null;
  split.addEventListener("pointerdown", (ev) => {
    drag = ev.pointerId;
    split.setPointerCapture(ev.pointerId);
    document.body.classList.add("is-resizing");
    ev.preventDefault();
  });
  split.addEventListener("pointermove", (ev) => { if (drag === ev.pointerId) set(ev.clientX - viewport.getBoundingClientRect().left); });
  const end = (ev) => { if (drag !== ev.pointerId) return; drag = null; document.body.classList.remove("is-resizing"); };
  split.addEventListener("pointerup", end);
  split.addEventListener("pointercancel", end);
  split.addEventListener("dblclick", () => set(300));
  split.addEventListener("keydown", (ev) => {
    if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
    ev.preventDefault();
    set((parseFloat(getComputedStyle(viewport).getPropertyValue("--rail")) || 300) + (ev.key === "ArrowRight" ? 16 : -16));
  });
}

function toggleRail() {
  const on = viewport.dataset.rail !== "on";
  viewport.dataset.rail = on ? "on" : "off";
  if (!narrow.matches) store("unfold.rail.open", on ? "1" : "0");
}

async function boot() {
  mountTopbar($("topbar"), { onSearch: () => mountPalette.open(), onToggleRail: toggleRail });
  mountRail($("rail"));
  mountRailSplit();
  const syncRail = () => {
    viewport.dataset.rail = !narrow.matches && storage("unfold.rail.open") !== "0" ? "on" : "off";
  };
  syncRail();
  narrow.addEventListener("change", syncRail);
  // On a phone the rail is a drawer: close it after choosing something.
  $("rail").addEventListener("click", (ev) => { if (narrow.matches && ev.target.closest("a")) viewport.dataset.rail = "off"; });

  mountPalette.bind({ toggleRail, closeDetail: () => {
    if (narrow.matches && viewport.dataset.rail === "on") toggleRail();
    else page.querySelector(".detail-head button")?.click();
  } });

  try { await document.fonts?.ready; } catch { /* measure with fallbacks */ }
  try {
    S.model = await api("/api/model");
  } catch {
    setLiveState("down");
    page.replaceChildren(empty("Can’t reach the server", "Restart it from your terminal with unfold <path>.", "alert"));
    return;
  }
  setBrand(S.model.app, S.model.root);
  await render();
  connectEvents(debounce(refresh, 120));
}

window.addEventListener("hashchange", () => {
  if (narrow.matches) viewport.dataset.rail = "off";
  if (S.model) render();
});
boot();
