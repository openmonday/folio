/* What a document shows when it belongs to a view: a quiet state line above
 * its title (linking to the view) and, below the title, tabs for its sibling
 * documents. Dependencies live in the view's detail panel. */
import { el, icon } from "../dom.js";
import { href } from "../router.js";
import { glyph, stateLabel, tabs } from "../ui/components.js";

/** Returning to a collection and inspecting an item are distinct actions. */
export function contextNav({ view, node }) {
  return el("nav", { class: "doc-location", "aria-label": view.title }, [
    el("a", { href: href.view(view) }, [icon("arrowLeft", 14), view.title]),
    el("a", { href: href.view(view, node.id), title: `Show details for ${node.title}` }, [
      glyph(node.state, 13), `${stateLabel(node.state)} · Details`,
    ]),
  ]);
}

export function contextTabs({ node }, path) {
  if (node.docs.length < 2) return null;
  return el("div", { class: "doc-context" }, [
    tabs(node.docs.map((d) => ({ label: d.label, href: href.doc(d.path), current: d.path === path, title: d.path })), { label: "Documents" }),
  ]);
}

/** "Export a view: interface" reads as "Export a view" under an Interface tab. */
export function trimTitle(title, { node }, path) {
  const doc = node.docs.find((d) => d.path === path);
  if (!doc) return title;
  const m = title.match(/^(.*?)\s*[:：—–-]\s*([^:：—–-]+)$/);
  return m && m[2].trim().toLowerCase() === doc.label.toLowerCase() ? m[1] : title;
}
