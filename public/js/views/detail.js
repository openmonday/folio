/* Side panel for the selected node: what it is, its documents, and what it
 * depends on. */
import { el, icon } from "../dom.js";
import { dependentsOf, nodeOf } from "../model.js";
import { href } from "../router.js";
import { badge, chips, facts, stateBadge, tag } from "../ui/components.js";
import { fmtDay } from "../util.js";

const related = (view, ids, mode) => chips(ids.map((id) => {
  const n = nodeOf(view, id);
  return { title: n?.title || id, state: n?.state || "unknown", href: n ? href.item(view, n, mode) : null };
}));

export function renderDetail(view, node, { mode, onClose }) {
  const needs = node.deps;
  const unblocks = dependentsOf(view, node.id).map((n) => n.id);
  const due = view.due?.find((r) => r.node === node.id);
  const extra = [node.tag ? tag(node.tag) : null, ...(node.badges || []).map((b) => badge(b.text, b.tone))].filter(Boolean);
  return el("aside", { class: "detail", "aria-label": `Details for ${node.title}` }, [
    el("header", { class: "detail-head" }, [
      stateBadge(node.state),
      el("button", { type: "button", class: "icon-btn", title: "Close (Esc)", "aria-label": "Close details", onclick: onClose }, [icon("x", 15)]),
    ]),
    el("h2", { class: "detail-title" }, [node.docs.length
      ? el("a", { href: href.item(view, node) }, [node.title]) : node.title]),
    node.summary ? el("p", { class: "detail-summary" }, [node.summary]) : null,
    extra.length ? el("div", { class: "detail-badges" }, extra) : null,
    due ? el("p", { class: "detail-note" }, [icon("repeat", 13), `Review ${fmtDay(due.due)} · level ${due.level}`]) : null,
    node.docs.length ? el("div", { class: "detail-docs" }, node.docs.map((d, i) => el("a", {
      class: `btn${i === 0 ? " btn-primary" : ""}`, href: href.doc(d.path), title: d.path,
    }, [d.label]))) : null,
    needs.length ? el("section", { class: "detail-sec" }, [el("h3", {}, ["Depends on"]), related(view, needs, mode)]) : null,
    unblocks.length ? el("section", { class: "detail-sec" }, [el("h3", {}, ["Unblocks"]), related(view, unblocks, mode)]) : null,
    ...(node.lists || []).map((l) => el("section", { class: "detail-sec", "data-tone": l.tone }, [
      el("h3", {}, [l.label]), el("ul", { class: "detail-bullets" }, l.items.map((b) => el("li", {}, [b]))),
    ])),
    node.meta.length ? el("section", { class: "detail-sec" }, [facts(node.meta, { stacked: true })]) : null,
    el("p", { class: "detail-id" }, [node.id]),
  ]);
}
