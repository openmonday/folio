/* Card presentation: one quiet card per node, grouped by `group`. Cards carry
 * a title, two lines of summary, and only the facts worth noticing. */
import { el } from "../dom.js";
import { nodeOf } from "../model.js";
import { glyph } from "../ui/components.js";

const QUIET = new Set(["ok", "done"]);

function card(view, node, { selected, onSelect }) {
  const uses = node.deps.map((id) => nodeOf(view, id)?.title || id);

  return el("button", {
    type: "button", class: `card${selected === node.id ? " is-selected" : ""}`, "data-state": node.state,
    onclick: () => onSelect(node.id),
  }, [
    node.group ? el("span", { class: "card-group" }, [node.group]) : null,
    el("span", { class: "card-title" }, [QUIET.has(node.state) ? null : glyph(node.state, 13), node.title]),
    node.summary ? el("span", { class: "card-summary" }, [node.summary]) : null,
    uses.length ? el("span", { class: "card-foot", title: uses.join(", ") }, [`Uses ${uses.join(", ")}`]) : null,
  ]);
}

export function renderCards(view, ctx) {
  return el("div", { class: "card-grid" }, view.nodes.map((n) => card(view, n, ctx)));
}
