/* A document is a normal link (including modifier clicks and open in new tab).
 * Inspecting the item is a separate button, or the whole target if there is
 * no document. Never nest a button inside a link. */
import { el, icon } from "../dom.js";
import { nodeKey } from "../model.js";
import { href } from "../router.js";

export function itemControl(view, node, { selected, justDone, onSelect }, { style, ...attrs }, children) {
  const expanded = selected === node.id;
  const fresh = justDone.has(nodeKey(view, node));
  attrs.class += `${expanded ? " is-selected" : ""}${fresh ? " just-done" : ""}`;
  attrs["data-state"] = node.state;
  const label = `${expanded ? "Close" : "Show"} details for ${node.title}`;
  const details = {
    type: "button", title: label, "aria-label": label, "aria-expanded": String(expanded),
    onclick: () => onSelect(node.id),
  };
  const hasDoc = Boolean(node.docs[0]?.path);
  return el("span", { class: "item-actions", "data-key": node.id, style }, [
    hasDoc
      ? el("a", { ...attrs, href: href.item(view, node) }, children)
      : el("button", { ...attrs, ...details }, children),
    hasDoc ? el("button", { ...details, class: "icon-btn item-info" }, [icon("info", 15)]) : null,
  ]);
}
