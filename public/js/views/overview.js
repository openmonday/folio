/* The landing page. One thing in focus (what to do now), a short queue
 * behind it, the views, and what changed. Everything else is a click away. */
import { S } from "../state.js";
import { el, icon } from "../dom.js";
import { href } from "../router.js";
import { dependentsOf, nodeOf, views } from "../model.js";
import { chips, empty, glyph, section, stateLabel, tag } from "../ui/components.js";
import { daysBetween, today } from "../util.js";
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

function focusCard({ view, node, why, mode }) {
  const go = href.view(view, node.id, mode || null);
  const doc = node.docs[0];
  const then = dependentsOf(view, node.id).slice(0, 3).map((n) => ({ title: n.title, state: n.state, href: href.view(view, n.id) }));
  return el("article", { class: "focus", "data-state": node.state }, [
    el("p", { class: "focus-why" }, [glyph(node.state, 13), why, el("span", { class: "muted" }, [` · ${view.title}`])]),
    el("h2", { class: "focus-title" }, [el("a", { href: doc ? href.doc(doc.path) : go }, [node.title])]),
    node.summary ? el("p", { class: "focus-summary" }, [node.summary]) : null,
    then.length ? el("p", { class: "focus-then" }, [el("span", { class: "muted" }, ["Then "]), chips(then)]) : null,
    el("div", { class: "focus-actions" }, [
      doc ? el("a", { class: "btn btn-primary", href: href.doc(doc.path) }, [`Open ${doc.label.toLowerCase()}`]) : null,
      el("a", { class: "btn btn-quiet", href: go }, [`Show in ${view.title}`, icon("arrowRight", 13)]),
    ]),
  ]);
}

function queueRow({ view, node, why, mode }) {
  return el("li", {}, [el("a", { class: "row-link", href: href.view(view, node.id, mode || null), title: stateLabel(node.state) }, [
    glyph(node.state, 14),
    el("span", { class: "row-link-title" }, [node.title]),
    node.tag ? tag(node.tag) : null,
    el("span", { class: "row-link-aside" }, [why]),
  ])]);
}

export function renderOverview(host) {
  const model = S.model;
  document.title = model.name;
  if (!model.docCount && !model.views.length) {
    host.replaceChildren(el("div", { class: "page overview" }, [empty("No Markdown here yet", "Add .md files to this folder, or open another one. Plans, issues, and module maps appear on their own.", "folder")]));
    return;
  }

  const [first, ...rest] = agenda();
  host.replaceChildren(el("div", { class: "page overview" }, [
    first ? focusCard(first) : null,
    rest.length ? section("Next", el("ul", { class: "rows" }, rest.slice(0, 6).map(queueRow))) : null,
    model.views.length ? section("Views", el("ul", { class: "view-rows" }, model.views.map(viewRow))) : null,
    !first && !model.views.length ? empty("Nothing to do here", "This folder is a library: browse it from the files on the left.", "book") : null,
    problemsPanel(model.diagnostics),
  ]));
}
