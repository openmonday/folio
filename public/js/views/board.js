/* Board presentation: one column per state, in the order work moves. */
import { el } from "../dom.js";
import { nodeOf } from "../model.js";
import { glyph, stateLabel, tag } from "../ui/components.js";

const COLUMNS = ["active", "ready", "waiting", "unknown", "breach", "ok", "done", "skipped", "dropped"];

function card(view, node, { selected, justDone, onSelect }) {
  const waitingOn = node.state === "waiting" ? (node.open || []).map((id) => nodeOf(view, id)?.title || id) : [];
  return el("button", {
    type: "button",
    class: `board-card${selected === node.id ? " is-selected" : ""}${justDone.has(`${view.id}#${node.id}`) ? " just-done" : ""}`,
    "data-state": node.state,
    onclick: () => onSelect(node.id),
  }, [
    el("span", { class: "board-title" }, [node.title]),
    node.summary ? el("span", { class: "board-summary" }, [node.summary]) : null,
    waitingOn.length ? el("span", { class: "board-wait" }, [`After ${waitingOn.join(", ")}`]) : null,
    node.tag || node.group ? el("span", { class: "board-foot" }, [node.tag ? tag(node.tag) : null, node.group ? el("span", {}, [node.group]) : null]) : null,
  ]);
}

export function renderBoard(view, ctx) {
  const present = COLUMNS.filter((s) => view.nodes.some((n) => n.state === s));
  return el("div", { class: "board", style: { "--cols": String(present.length) } }, present.map((state) => el("section", { class: "board-col", "data-state": state }, [
    el("header", { class: "board-head" }, [glyph(state, 13), stateLabel(state)]),
    el("div", { class: "board-cards" }, view.nodes.filter((n) => n.state === state).map((n) => card(view, n, ctx))),
  ])));
}
