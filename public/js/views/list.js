/* List presentation: rows grouped by `group` (when nodes have one) or by state. */
import { el } from "../dom.js";
import { glyph, stateLabel, tag } from "../ui/components.js";
import { fmtDay } from "../util.js";

const STATE_ORDER = ["active", "ready", "waiting", "unknown", "breach", "done", "ok", "skipped", "dropped"];

function row(view, node, { selected, justDone, onSelect }) {
  return el("li", {}, [el("button", {
    type: "button",
    class: `list-row${selected === node.id ? " is-selected" : ""}${justDone.has(`${view.id}#${node.id}`) ? " just-done" : ""}`,
    "data-state": node.state,
    title: stateLabel(node.state),
    onclick: () => onSelect(node.id),
  }, [
    glyph(node.state, 15),
    el("span", { class: "list-main" }, [
      el("span", { class: "list-title" }, [node.title]),
      node.summary ? el("span", { class: "list-summary" }, [node.summary]) : null,
    ]),
    el("span", { class: "list-side" }, [
      node.tag ? tag(node.tag) : null,
      node.day ? el("span", { class: "list-day" }, [fmtDay(node.day)]) : null,
    ]),
  ])]);
}

function groups(view) {
  const byGroup = view.nodes.some((n) => n.group);
  const map = new Map();
  for (const n of view.nodes) {
    const key = byGroup ? (n.group || "Other") : n.state;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(n);
  }
  const entries = [...map];
  if (!byGroup) entries.sort((a, b) => STATE_ORDER.indexOf(a[0]) - STATE_ORDER.indexOf(b[0]));
  return entries.map(([key, nodes]) => ({ key, byGroup, nodes }));
}

export function renderList(view, ctx) {
  return el("div", { class: "list-view" }, groups(view).map(({ key, byGroup, nodes }) => el("section", { class: "list-group" }, [
    el("h3", { class: "group-label" }, [byGroup ? key : stateLabel(key)]),
    el("ul", { class: "list-rows" }, nodes.map((n) => row(view, n, ctx))),
  ])));
}
