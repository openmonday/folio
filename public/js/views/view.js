/* One view: a quiet header, the chosen presentation, and node details. */
import { S } from "../state.js";
import { el } from "../dom.js";
import { go, href } from "../router.js";
import { nodeOf, viewsOfLens } from "../model.js";
import { crumbs, legend, shape, tabs } from "../ui/components.js";
import { storage, store } from "../util.js";
import { dueBlock, INLINE, renderBlock } from "./blocks.js";
import { renderDetail } from "./detail.js";
import { problemsPanel } from "./diagnostics.js";
import { known, PRESENTATIONS } from "./presentations.js";

const narrow = () => matchMedia("(max-width: 760px)").matches;

export function chooseMode(view, requested) {
  const offered = view.presentations.filter(known);
  const ok = (m) => offered.includes(m);
  if (ok(requested)) return requested;
  const mode = [storage(`unfold.mode.${view.id}`), offered[0]].find((m) => m && ok(m)) || "list";
  if (narrow() && PRESENTATIONS[mode]?.wide) return offered.find((m) => PRESENTATIONS[m].compact) || offered.find((m) => !PRESENTATIONS[m].wide) || mode;
  return mode;
}

function viewProblems(view) {
  const paths = new Set([view.path, ...view.nodes.flatMap((n) => n.docs.map((d) => d.path))]);
  return (S.model?.diagnostics || []).filter((d) => paths.has(d.path));
}

export function renderViewPage(host, view, route) {
  let observer;
  const mode = chooseMode(view, route.mode);
  const node = route.node && nodeOf(view, route.node);
  const selected = node?.id ?? null;
  const select = (id) => {
    const scrollable = ".view-body > :first-child";
    const left = host.querySelector(scrollable)?.scrollLeft;
    go(href.view(view, id, mode), { replace: true });
    // The route rebuilds the view. Restore the canvas and move focus between
    // the invoking control and the panel, including when dismissed with Esc.
    const canvas = host.querySelector(scrollable);
    if (canvas && left) canvas.scrollLeft = left;
    const target = id ? ".detail-head button" : `.item-actions[data-key="${CSS.escape(selected)}"] button`;
    host.querySelector(target)?.focus({ preventScroll: true });
  };
  const ctx = { selected, justDone: S.justDone, onSelect: (id) => select(id === selected ? null : id) };

  const offered = view.presentations.filter(known);
  const inline = view.blocks.filter((b) => INLINE.has(b.type)).map(renderBlock);
  const stacked = view.blocks.filter((b) => !INLINE.has(b.type)).map(renderBlock).filter(Boolean);
  const due = dueBlock(view);
  const siblings = viewsOfLens(view.lens);

  const body = el("div", { class: `view-body mode-${mode}` });
  const detailHost = el("div", { class: "detail-host", hidden: !node });
  const present = ["done", "active", "ready", "waiting", "skipped", "dropped", "unknown", "breach"].filter((s) => view.summary.counts[s]);

  host.replaceChildren(el("div", { class: `view-page${node ? " has-detail" : ""}`, "data-mode": mode }, [
    el("header", { class: "view-head" }, [
      siblings.length > 1 ? crumbs([{ label: view.lensLabel, href: href.lens(view.lens) }, { label: view.title }]) : null,
      el("div", { class: "view-title-row" }, [
        el("div", { class: "view-title" }, [
          el("h1", {}, [view.title]),
          el("div", { class: "view-sub" }, [shape(view.nodes.map((n) => n.state)), ...inline]),
        ]),
        offered.length > 1 ? tabs(offered.map((p) => ({
          label: PRESENTATIONS[p].label, href: href.view(view, selected, p), current: p === mode,
          onclick: () => store(`unfold.mode.${view.id}`, p),
        })), { label: "Presentation" }) : null,
      ]),
      stacked.length || due ? el("div", { class: "view-blocks" }, [...stacked, due]) : null,
      problemsPanel(viewProblems(view)),
    ]),
    el("div", { class: "view-main" }, [
      el("div", { class: "view-canvas" }, [body, present.length > 1 && ["graph", "outline"].includes(mode) ? legend(present) : null]),
      detailHost,
    ]),
  ]));

  if (node) detailHost.append(renderDetail(view, node, { mode, onClose: () => select(null) }));

  const draw = () => {
    if (!view.nodes.length) { body.replaceChildren(el("p", { class: "muted pad" }, ["Nothing here yet."])); return; }
    const p = PRESENTATIONS[mode];
    const size = {};
    if (p.sized) {
      const canvas = body.parentElement;
      size.width = canvas.clientWidth - 2;
      size.height = Math.max(320, window.innerHeight - canvas.getBoundingClientRect().top - 40);
    }
    body.replaceChildren(p.render(view, { ...ctx, ...size }));
  };
  draw();
  if (PRESENTATIONS[mode].sized) {
    let lastW = body.parentElement.clientWidth;
    observer = new ResizeObserver(() => {
      const w = body.parentElement.clientWidth;
      if (Math.abs(w - lastW) > 8) { lastW = w; draw(); }
    });
    observer.observe(body.parentElement);
  }
  document.title = `${view.title} · ${S.model?.app ?? ""}`;
  // Bring a deep-linked node into view, but never move the page under a click:
  // only scroll when the selected node is entirely off screen.
  requestAnimationFrame(() => {
    const it = body.querySelector(".is-selected");
    if (!it) return;
    const r = it.getBoundingClientRect();
    const port = document.getElementById("main")?.getBoundingClientRect() || { top: 0, bottom: innerHeight, left: 0, right: innerWidth };
    const hidden = r.bottom < port.top || r.top > port.bottom || r.right < port.left || r.left > port.right;
    if (hidden) it.scrollIntoView({ block: "center", inline: "center" });
  });
  return () => observer?.disconnect();
}
