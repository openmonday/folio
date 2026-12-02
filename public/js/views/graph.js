/* Dependency graph presentation: layered columns with orthogonal edges.
 * Works for any view whose nodes have `deps`; the layout engine is in
 * graph/layout.js. */
import { el, svg } from "../dom.js";
import { layoutGraph } from "../graph/layout.js";
import { glyph, stateLabel } from "../ui/components.js";

const SATISFIED = new Set(["done", "skipped", "ok"]);

// The quiet line under a title: where it lives, when, and what is worth noticing.
function footOf(node, rich) {
  const day = node.day ? node.day.slice(5).replace("-", "/") : null;
  const parts = [node.tag, day || node.group].filter(Boolean).map((t) => el("span", {}, [t]));
  // Only flags and progress; counts of entries belong in the detail panel.
  if (rich) for (const b of (node.badges || []).filter((x) => x.tone !== "neutral" || /\d+\/\d+/.test(x.text))) parts.push(el("span", { "data-tone": b.tone }, [b.text]));
  return parts.length ? parts : null;
}

function nodeButton(it, node, L, { selected, fresh, onSelect, rich }) {
  const { y, h, layer } = it;
  const foot = footOf(node, rich);
  return el("button", {
    type: "button",
    class: `node${selected ? " is-selected" : ""}${fresh ? " just-done" : ""}`,
    "data-state": node.state,
    "data-key": node.id,
    style: { left: `${L.colX[layer]}px`, top: `${y - h / 2}px`, width: `${L.colW[layer]}px`, height: `${h}px` },
    title: `${node.title} · ${stateLabel(node.state)}${node.summary ? `\n${node.summary}` : ""}`,
    "aria-pressed": String(selected),
    "aria-label": `${node.title}, ${stateLabel(node.state)}`,
    onclick: () => onSelect(node.id),
  }, [
    glyph(node.state, 14),
    el("span", { class: "node-title" }, [node.title]),
    rich && node.summary ? el("span", { class: "node-summary", style: { "-webkit-line-clamp": String(3 - (it.lines || 1)) } }, [node.summary]) : null,
    foot ? el("span", { class: "node-foot" }, foot) : null,
  ]);
}

function edgeLayer(L) {
  const s = svg("svg", { width: L.Wtot, height: L.H, viewBox: `0 0 ${L.Wtot} ${L.H}`, "aria-hidden": "true" });
  const defs = svg("defs");
  for (const id of ["arrow-open", "arrow-done", "arrow-lit"]) {
    defs.append(svg("marker", {
      id, class: id, viewBox: "0 0 8 8", refX: "7.5", refY: "4", markerWidth: "7", markerHeight: "7",
      markerUnits: "userSpaceOnUse", orient: "auto",
    }, [svg("path", { d: "M0,0.6 L7.5,4 L0,7.4 Z" })]));
  }
  s.append(defs);
  for (const e of [...L.edges].sort((a, b) => Number(b.satisfied) - Number(a.satisfied))) {
    s.append(svg("path", {
      class: "edge", "data-from": e.from, "data-to": e.to, "data-state": e.satisfied ? "done" : "open",
      d: e.d, "marker-end": `url(#${e.satisfied ? "arrow-done" : "arrow-open"})`,
    }));
  }
  return s;
}

function trace(canvas, key) {
  canvas.classList.toggle("is-tracing", Boolean(key));
  const near = new Set(key ? [key] : []);
  canvas.querySelectorAll(".edge").forEach((p) => {
    const { from, to, state } = p.dataset;
    const lit = Boolean(key) && (from === key || to === key);
    if (lit) { near.add(from); near.add(to); }
    p.classList.toggle("is-lit", lit);
    p.setAttribute("marker-end", `url(#${lit ? "arrow-lit" : state === "done" ? "arrow-done" : "arrow-open"})`);
  });
  canvas.querySelectorAll(".node").forEach((n) => n.classList.toggle("is-near", near.has(n.dataset.key)));
}

// Arrow keys walk the graph: ←/→ follow dependencies, ↑/↓ move within a column.
function keys(ev, L) {
  const button = ev.target.closest?.(".node");
  if (!button) return;
  const it = L.items.get(button.dataset.key);
  const nearest = (list) => list.filter(Boolean).sort((a, b) => Math.abs(a.y - it.y) - Math.abs(b.y - it.y))[0];
  let next = null;
  if (ev.key === "ArrowRight") next = nearest(L.edges.filter((e) => e.from === it.id).map((e) => L.items.get(e.to)));
  else if (ev.key === "ArrowLeft") next = nearest(L.edges.filter((e) => e.to === it.id).map((e) => L.items.get(e.from)));
  else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
    const col = (L.layers[it.layer] || []).filter((x) => !x.dummy);
    next = col[col.indexOf(it) + (ev.key === "ArrowDown" ? 1 : -1)];
  } else return;
  ev.preventDefault();
  if (next) button.parentElement.querySelector(`.node[data-key="${CSS.escape(next.id)}"]`)?.focus();
}

export function renderGraph(view, { selected, justDone, onSelect, width, height }) {
  const byId = new Map(view.nodes.map((n) => [n.id, n]));
  const nodes = view.nodes.map((n, order) => ({
    id: n.id, order, title: n.title,
    dependencies: n.deps.map((id) => ({ id, satisfied: SATISFIED.has(byId.get(id)?.state) })),
  }));
  // A small graph has room to say what each node is about.
  const rich = view.nodes.length <= 12 && view.nodes.some((n) => n.summary);
  const L = layoutGraph(nodes, Math.max(360, width), Math.max(260, height), rich ? { nodeH: 104, minW: 232 } : { compactH: 60 });
  const items = L.layers.flatMap((l) => l.filter((it) => !it.dummy));
  const canvas = el("div", { class: "graph-canvas", style: { width: `${L.Wtot}px`, height: `${L.H}px` } }, [
    edgeLayer(L),
    ...items.map((it) => nodeButton(it, byId.get(it.id), L, {
      selected: it.id === selected, fresh: justDone.has(`${view.id}#${it.id}`), onSelect, rich,
    })),
  ]);
  canvas.style.marginLeft = `${Math.max(0, Math.round((width - L.Wtot) / 2))}px`;
  canvas.addEventListener("mouseover", (ev) => trace(canvas, ev.target.closest?.(".node")?.dataset.key ?? selected ?? null));
  canvas.addEventListener("focusin", (ev) => trace(canvas, ev.target.closest?.(".node")?.dataset.key ?? null));
  canvas.addEventListener("mouseleave", () => trace(canvas, selected ?? null));
  canvas.addEventListener("keydown", (ev) => keys(ev, L));
  if (selected) trace(canvas, selected);
  return el("div", { class: "graph-scroll" }, [canvas]);
}
