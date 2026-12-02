/* What a document shows when it belongs to a view: a quiet state line above
 * its title (linking to the view) and, below the title, tabs for its sibling
 * documents. Dependencies live in the view's detail panel. */
import { el } from "../dom.js";
import { href } from "../router.js";
import { glyph, stateLabel, tabs } from "../ui/components.js";

/** A glyph beside the title: the item's state, linking to it in its view. */
export function contextState({ view, node }) {
  return el("a", { class: "doc-title-state", "data-state": node.state, href: href.view(view, node.id), title: `${stateLabel(node.state)} · show in ${view.title}`, "aria-label": `${stateLabel(node.state)}, show in ${view.title}` }, [
    glyph(node.state, 16),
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
