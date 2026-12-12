/* Card presentation: the graph's node, given room for its summary. A glyph,
 * the title, two lines of summary, and one quiet foot line. */
import { el } from "../dom.js";
import { itemControl } from "./item.js";
import { nodeOf } from "../model.js";
import { glyph, stateLabel } from "../ui/components.js";

function card(view, node, ctx) {
  const uses = node.deps.map((id) => nodeOf(view, id)?.title || id);

  const foot = [node.group, uses.length ? `uses ${uses.join(", ")}` : null].filter(Boolean).join(" · ");
  return itemControl(view, node, ctx, {
    class: "card",
    title: `${node.title} · ${stateLabel(node.state)}`,
  }, [
    glyph(node.state, 14),
    el("span", { class: "card-title" }, [node.title]),
    node.summary ? el("span", { class: "card-summary" }, [node.summary]) : null,
    foot ? el("span", { class: "card-foot" }, [foot]) : null,
  ]);
}

export function renderCards(view, ctx) {
  return el("div", { class: "card-grid" }, view.nodes.map((n) => card(view, n, ctx)));
}
