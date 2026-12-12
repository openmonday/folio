/* The file rail: pinned documents, a filter, and the whole Markdown tree. */
import { S } from "../state.js";
import { el, icon } from "../dom.js";
import { href } from "../router.js";
import { flatDocs } from "../model.js";
import { debounce } from "../util.js";

const closed = new Set();
const opened = new Set();
let query = "";
let lastActive = null;
let nodes = {};

const FRESH_MS = 2 * 60 * 1000;
const label = (n) => n.name.replace(/\.(md|markdown)$/i, "");

function ancestors(path) {
  const parts = path.split("/").slice(0, -1);
  return parts.map((_, i) => parts.slice(0, i + 1).join("/"));
}

function isOpen(path, depth, total) {
  if (query) return true;
  if (closed.has(path)) return false;
  if (opened.has(path)) return true;
  return total <= 40 || (depth === 0 && total <= 120);
}

function fileRow(node, active) {
  const fresh = Date.now() - node.mtime < FRESH_MS;
  return el("li", {}, [el("a", {
    class: `row row-file${fresh ? " is-fresh" : ""}`,
    href: href.doc(node.path),
    title: node.path,
    "aria-current": active === node.path ? "page" : null,
    "data-path": node.path,
  }, [
    icon("file", 14),
    el("span", { class: "row-label" }, [label(node)]),
    fresh ? el("i", { class: "fresh-dot", title: "Changed in the last few minutes" }) : null,
  ])]);
}

function dirRow(node, depth, total, active) {
  const open = isOpen(node.path, depth, total);
  const toggle = el("button", {
    type: "button", class: "row row-dir", "aria-expanded": String(open), title: node.path,
    onclick: () => {
      if (open) { closed.add(node.path); opened.delete(node.path); } else { closed.delete(node.path); opened.add(node.path); }
      renderTree();
    },
  }, [
    icon("chevron", 13, { class: "icon caret" }),
    icon("folder", 14),
    el("span", { class: "row-label" }, [node.name]),
  ]);
  return el("li", { class: "dir", "data-open": String(open) }, [toggle, open ? list(node.children, depth + 1, total, active) : null]);
}

function list(children, depth, total, active) {
  return el("ul", { class: "tree" }, children.map((c) => (c.type === "dir" ? dirRow(c, depth, total, active) : fileRow(c, active))));
}

function filtered() {
  const q = query.toLowerCase();
  return flatDocs().filter((d) => d.path.toLowerCase().includes(q)).slice(0, 80);
}

function renderTree() {
  const { body } = nodes;
  if (!body) return;
  const keep = nodes.scroll.scrollTop;
  const model = S.model;
  const active = S.route.name === "doc" ? S.route.path : null;
  const hits = query ? filtered() : [];
  if (active && active !== lastActive) {
    if (query && !hits.some((d) => d.path === active)) {
      query = "";
      nodes.input.value = "";
    }
    for (const a of ancestors(active)) { closed.delete(a); opened.add(a); }
  }
  lastActive = active;
  if (query) {
    body.replaceChildren(hits.length
      ? el("ul", { class: "tree flat" }, hits.map((n) => fileRow({ ...n, name: n.path }, active)))
      : el("p", { class: "rail-empty" }, [`No documents match “${query}”.`]));
  } else if (!model?.tree.length) {
    body.replaceChildren(el("p", { class: "rail-empty" }, ["No Markdown documents here yet."]));
  } else {
    body.replaceChildren(list(model.tree, 0, model.docCount, active));
  }
  nodes.scroll.scrollTop = keep;
  requestAnimationFrame(() => {
    const cur = body.querySelector('[aria-current="page"]');
    if (!cur) return;
    const a = nodes.scroll.getBoundingClientRect();
    const b = cur.getBoundingClientRect();
    if (b.top < a.top + 40 || b.bottom > a.bottom - 20) cur.scrollIntoView({ block: "center" });
  });
}

function renderPins() {
  const pins = S.model?.pins || [];
  nodes.pins.replaceChildren(...pins.slice(0, 5).map((p) => el("a", {
    class: "pin", href: href.doc(p.path), title: p.path,
    "aria-current": S.route.name === "doc" && S.route.path === p.path ? "page" : null,
  }, [p.label])));
  nodes.pins.hidden = !pins.length;
}

export function mountRail(root) {
  const input = el("input", {
    type: "search", class: "rail-filter", placeholder: "Filter files", "aria-label": "Filter files", spellcheck: "false", autocomplete: "off",
  });
  const applyFilter = () => {
    const value = input.value.trim();
    if (query === value) return;
    query = value;
    renderTree();
  };
  input.addEventListener("input", debounce(applyFilter, 60));
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") { input.value = ""; applyFilter(); }
    if (ev.key === "Enter" && !ev.isComposing) {
      applyFilter(); // Enter can arrive before the debounced render.
      nodes.body.querySelector("a.row-file")?.click();
    }
  });
  nodes = {
    input,
    pins: el("nav", { class: "rail-pins", "aria-label": "Pinned documents" }),
    body: el("nav", { class: "rail-tree", "aria-label": "Documents" }),
  };
  nodes.scroll = el("div", { class: "rail-scroll" }, [nodes.body]);
  root.replaceChildren(
    el("div", { class: "rail-head" }, [
      el("label", { class: "rail-search" }, [icon("search", 14), input]),
      nodes.pins,
    ]),
    nodes.scroll,
  );
}

export function renderRail() {
  if (!nodes.body) return;
  renderPins();
  renderTree();
}
