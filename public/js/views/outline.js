/* Outline presentation: the dependency graph as an indented list. Each node
 * sits under the prerequisite it waits on longest; other prerequisites are
 * named beside it. Reads like a graph, fits a phone. */
import { el } from "../dom.js";
import { nodeOf } from "../model.js";
import { glyph, tag } from "../ui/components.js";

/** Depth-first order: roots first, each child under its deepest parent. */
export function outlineOrder(nodes) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const depth = new Map();
  const visiting = new Set();
  const depthOf = (n) => {
    if (depth.has(n.id)) return depth.get(n.id);
    if (visiting.has(n.id)) return 0;
    visiting.add(n.id);
    const d = Math.max(-1, ...n.deps.filter((id) => byId.has(id)).map((id) => depthOf(byId.get(id)))) + 1;
    visiting.delete(n.id);
    depth.set(n.id, d);
    return d;
  };
  nodes.forEach(depthOf);
  const parentOf = new Map(nodes.map((n) => {
    const deps = n.deps.filter((id) => byId.has(id) && depth.get(id) < depth.get(n.id));
    deps.sort((a, b) => depth.get(b) - depth.get(a));
    return [n.id, deps[0] ?? null];
  }));
  const kids = new Map();
  for (const n of nodes) {
    const p = parentOf.get(n.id);
    if (!kids.has(p)) kids.set(p, []);
    kids.get(p).push(n);
  }
  const out = [];
  const seen = new Set();
  const visit = (n, level) => {
    if (seen.has(n.id)) return;
    seen.add(n.id);
    out.push({ node: n, level, parent: parentOf.get(n.id) });
    for (const k of kids.get(n.id) || []) visit(k, level + 1);
  };
  for (const root of kids.get(null) || []) visit(root, 0);
  for (const n of nodes) visit(n, 0); // cycles: whatever is left
  return out;
}

export function renderOutline(view, { selected, justDone, onSelect }) {
  return el("ol", { class: "outline" }, outlineOrder(view.nodes).map(({ node, level, parent }) => {
    const also = node.deps.filter((id) => id !== parent).map((id) => nodeOf(view, id)?.title || id);
    return el("li", { style: { "--level": String(Math.min(level, 8)) } }, [el("button", {
      type: "button",
      class: `outline-row${selected === node.id ? " is-selected" : ""}${justDone.has(`${view.id}#${node.id}`) ? " just-done" : ""}`,
      "data-state": node.state,
      onclick: () => onSelect(node.id),
    }, [
      glyph(node.state, 14),
      el("span", { class: "outline-title" }, [node.title]),
      node.tag ? tag(node.tag) : null,
      also.length ? el("span", { class: "outline-also" }, [`also after ${also.join(", ")}`]) : null,
    ])]);
  }));
}
