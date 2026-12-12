/* The landing page. One thing in focus (what to do now), a short queue
 * behind it, the views, and what changed. Everything else is a click away. */
import { S } from "../state.js";
import { el, icon } from "../dom.js";
import { href } from "../router.js";
import { flatDocs, nodeOf, title, views } from "../model.js";
import { empty, glyph, section, stateLabel } from "../ui/components.js";
import { daysBetween, dirName, plural, relTime, today } from "../util.js";
import { viewRow } from "./collection.js";
import { problemsPanel } from "./diagnostics.js";

const FINISHED = new Set(["done", "skipped", "dropped"]);

/** Candidates for "what now", most pressing first, each with a reason. */
export function agenda() {
  const now = today();
  const out = [];
  for (const view of views()) {
    for (const node of view.nodes) {
      if (node.state === "active") out.push({ view, node, rank: 0, why: "In progress" });
      if (node.state === "breach" || node.state === "unknown") out.push({ view, node, rank: 0.5, why: "Needs attention" });
    }
    for (const node of view.nodes) {
      if (!node.day || FINISHED.has(node.state)) continue;
      const late = daysBetween(node.day, now);
      if (late >= 0) out.push({ view, node, rank: 1, why: late ? "Overdue" : "Planned for today", mode: "schedule" });
    }
    for (const item of view.due || []) {
      const node = nodeOf(view, item.node);
      if (node && item.due <= now) out.push({ view, node, rank: 2, why: "Due for review", mode: "list" });
    }
    for (const node of view.nodes) {
      if (node.state === "ready") out.push({ view, node, rank: 3, why: "Ready to start" });
    }
    for (const node of view.nodes) {
      if (node.state !== "waiting") continue;
      const first = nodeOf(view, node.open?.[0]);
      out.push({ view, node, rank: 4, why: first ? `After ${first.title}` : "Waiting" });
    }
  }
  const seen = new Set();
  return out.sort((a, b) => a.rank - b.rank).filter(({ view, node }) => {
    const key = `${view.id}#${node.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// The one thing in focus: why, what, and a line of context. The title opens it.
function focus({ view, node, why, mode }) {
  return el("article", { class: "focus", "data-state": node.state }, [
    el("div", { class: "focus-why" }, [
      glyph(node.state, 13), `${why} ·`, el("a", { href: href.view(view, null, mode) }, [view.title]),
    ]),
    el("h2", { class: "focus-title" }, [el("a", { href: href.item(view, node, mode) }, [node.title])]),
    node.summary ? el("p", { class: "focus-summary" }, [node.summary]) : null,
  ]);
}

// Reasons worth repeating in a row; "Waiting" and "Ready" are what the glyph says.
const ASIDE = new Set(["Needs attention", "Overdue", "Planned for today", "Due for review"]);

function queueRow({ view, node, why, mode }) {
  return el("li", {}, [el("a", { class: "row-link", href: href.item(view, node, mode), title: `${stateLabel(node.state)} · ${view.title}` }, [
    glyph(node.state, 14),
    el("span", { class: "row-link-title" }, [node.title]),
    ASIDE.has(why) ? el("span", { class: "row-link-aside" }, [why]) : null,
  ])]);
}

/** A plain library can be browsed to the end even with the file rail closed.
 * Alongside views, keep the list short and use the server's recent slice. */
export function overviewDocuments(model) {
  const pins = model.pins.slice(0, 5);
  const pinned = new Set(pins.map((p) => p.path));
  const files = model.views.length ? model.recent : flatDocs(model.tree).sort((a, b) => b.mtime - a.mtime);
  return { pins, files: files.filter((d) => !pinned.has(d.path)) };
}

function fileRow(doc) {
  const location = doc.label && doc.label !== title(doc) ? doc.path : dirName(doc.path);
  return el("li", {}, [el("a", { class: "row-link doc-row", href: href.doc(doc.path), title: doc.path }, [
    icon("file", 15),
    el("span", { class: "row-link-title" }, [doc.label || title(doc)]),
    location ? el("span", { class: "row-link-path" }, [location]) : null,
    doc.mtime ? el("span", { class: "row-link-aside" }, [relTime(doc.mtime)]) : null,
  ])]);
}

// Keep expanded rows available when returning from a document or a live refresh.
let visible = 12;
function documents(files, library) {
  if (!files.length) return null;
  const list = el("ul", { class: "rows" }, files.slice(0, visible).map(fileRow));
  const block = section(library ? "Documents" : "Recent documents", list);
  if (files.length > visible) {
    const more = el("button", { type: "button", class: "btn btn-quiet show-more", onclick: () => {
      const start = list.childElementCount;
      visible = start + 40;
      list.append(...files.slice(start, visible).map(fileRow));
      list.children[start].firstElementChild.focus({ preventScroll: true });
      if (list.childElementCount === files.length) more.remove();
    } }, ["Show more documents", icon("chevronDown", 14)]);
    block.append(more);
  }
  return block;
}

export function renderOverview(host) {
  const model = S.model;
  document.title = model.name;
  const library = !model.views.length;
  const { pins, files } = overviewDocuments(model);
  const [first, ...rest] = agenda();
  host.replaceChildren(el("div", { class: "page overview" }, [
    library && !model.docCount ? empty("No Markdown here yet", "Add .md or .markdown files to this folder, or open another one.", "folder") : null,
    library && model.docCount ? el("header", { class: "ov-head" }, [
      el("h1", {}, [model.name]),
      el("p", { class: "ov-sub" }, [plural(model.docCount, "Markdown document")]),
    ]) : null,
    first ? focus(first) : null,
    rest.length ? section("Next", el("ul", { class: "rows" }, rest.slice(0, 5).map(queueRow))) : null,
    !library ? section("Views", el("ul", { class: "view-rows" }, model.views.map(viewRow))) : null,
    pins.length ? section("Pinned", el("ul", { class: "rows" }, pins.map(fileRow))) : null,
    documents(files, library),
    problemsPanel(model.diagnostics),
  ]));
}
