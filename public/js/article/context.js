/* The strip under a document's title when the document belongs to a view:
 * its state (which links to the view), its sibling documents, and what it
 * waits on or unblocks. Everything else lives in the view's detail panel. */
import { el } from "../dom.js";
import { href } from "../router.js";
import { dependentsOf, nodeOf } from "../model.js";
import { chips, glyph, stateLabel, tabs } from "../ui/components.js";

const linked = (view, ids) => chips(ids.slice(0, 8).map((id) => {
  const n = nodeOf(view, id);
  const doc = n?.docs[0]?.path;
  return { title: n?.title || id, state: n?.state || "unknown", href: doc ? href.doc(doc) : n ? href.view(view, id) : null };
}));

export function contextStrip({ view, node }, path) {
  const needs = node.deps;
  const unblocks = dependentsOf(view, node.id).map((n) => n.id);
  return el("section", { class: "doc-context", "data-state": node.state, "aria-label": `${view.lensLabel} item` }, [
    el("div", { class: "doc-context-top" }, [
      el("a", { class: "doc-context-state", "data-state": node.state, href: href.view(view, node.id), title: `Show in ${view.title}` }, [
        glyph(node.state, 13), stateLabel(node.state),
      ]),
      node.docs.length > 1 ? tabs(node.docs.map((d) => ({ label: d.label, href: href.doc(d.path), current: d.path === path, title: d.path })), { label: "Documents" }) : null,
    ]),
    needs.length || unblocks.length ? el("dl", { class: "doc-context-rels" }, [
      needs.length ? el("div", {}, [el("dt", {}, ["After"]), el("dd", {}, [linked(view, needs)])]) : null,
      unblocks.length ? el("div", {}, [el("dt", {}, ["Before"]), el("dd", {}, [linked(view, unblocks)])]) : null,
    ]) : null,
  ]);
}
