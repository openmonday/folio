/* Brand, tabs, search button, live indicator, and theme toggle. */
import { S } from "../state.js";
import { el, icon } from "../dom.js";
import { href } from "../router.js";
import { lensGroups } from "../model.js";
import { initTheme } from "../theme.js";

let nodes = {};

export function mountTopbar(root, { onSearch, onToggleRail }) {
  nodes = {
    brand: el("a", { class: "brand", href: href.overview() }, [
      el("span", { class: "brand-mark" }, [icon("asterisk", 16, { "stroke-width": "2.2" })]),
      el("span", { class: "wordmark" }, ["unfold"]),
    ]),
    tabs: el("nav", { class: "tabs", "aria-label": "Views" }),
    live: el("div", { class: "live", "data-state": "up", title: "Live: changes to the files appear here on their own." }, [el("i"), el("span", {}, ["Live"])]),
    theme: el("button", { class: "icon-btn", type: "button" }),
    root: el("button", { class: "icon-btn", type: "button", title: "Show or hide files (B)", "aria-label": "Toggle files", onclick: onToggleRail }, [icon("sidebar", 16)]),
    search: el("button", { class: "search-btn", type: "button", onclick: onSearch, title: "Search (/ or ⌘K)", "aria-label": "Search" }, [
      icon("search", 14), el("span", {}, ["Search"]), el("kbd", {}, ["⌘K"]),
    ]),
    progressFill: el("div", { class: "topbar-progress-fill" }),
  };
  nodes.progress = el("div", { class: "topbar-progress", hidden: true }, [nodes.progressFill]);
  root.replaceChildren(
    nodes.root, nodes.brand, nodes.tabs,
    el("div", { class: "topbar-tools" }, [nodes.live, nodes.search, nodes.theme]),
    nodes.progress,
  );
  initTheme(nodes.theme);
}

export function setTopbarProgress(percent) {
  if (!nodes.progress || !nodes.progressFill) return;
  if (percent == null) {
    nodes.progress.hidden = true;
    nodes.progressFill.style.width = "0%";
    return;
  }
  nodes.progress.hidden = false;
  nodes.progressFill.style.width = `${Math.max(0, Math.min(100, percent))}%`;
}

export function setBrand(name, root) {
  nodes.brand.querySelector(".wordmark").textContent = name;
  nodes.brand.title = root || "";
  document.title = name;
}

export function renderTabs() {
  const route = S.route;
  const tab = (id, label, hash, selected) => el("a", {
    class: "tab", href: hash, "aria-current": selected ? "page" : null, "data-tab": id,
  }, [label]);

  const tabs = [tab("overview", "Overview", href.overview(), route.name === "overview")];
  for (const g of lensGroups()) {
    const single = g.views.length === 1 ? g.views[0] : null;
    tabs.push(tab(g.lens, g.label, single ? href.view(single) : href.lens(g.lens),
      (route.name === "lens" || route.name === "view") && route.lens === g.lens));
  }
  nodes.tabs.replaceChildren(...tabs);
  const cur = nodes.tabs.querySelector('[aria-current="page"]');
  cur?.scrollIntoView({ inline: "nearest", block: "nearest" });
}

export function setLiveState(state) {
  const live = nodes.live;
  if (!live) return;
  live.dataset.state = state;
  live.title = state === "up" ? "Live: changes to the files appear here on their own."
    : state === "stale" ? "Reconnecting to the local server." : "Offline: restart the server from your terminal.";
  live.querySelector("span").textContent = state === "up" ? "Live" : state === "stale" ? "Reconnecting" : "Offline";
}

export function flashLive() {
  const live = nodes.live;
  live.classList.remove("is-tick");
  void live.offsetWidth;
  live.classList.add("is-tick");
}
