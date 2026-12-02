/* Presentational components. Each takes plain data and returns a DOM node;
 * none reads page state, touches the router, or knows which lens a view came
 * from. The gallery (#/_/components) shows every one of them. */
import { el, icon, svg } from "../dom.js";
import { STATE_LABEL } from "../model.js";
import { daysBetween, fmtDay, plural, today } from "../util.js";

/* ---------- status ---------- */

/** A small status glyph; shape (not just colour) carries the state. */
export function glyph(kind, size = 14) {
  const s = svg("svg", {
    class: "glyph", "data-kind": kind, viewBox: "0 0 16 16",
    width: size, height: size, "aria-hidden": "true", focusable: "false",
  });
  const ring = (cls = "") => svg("circle", { cx: 8, cy: 8, r: 6.25, class: `g-ring${cls}` });
  switch (kind) {
    case "done":
    case "ok":
      s.append(svg("circle", { cx: 8, cy: 8, r: 7, class: "g-fill" }), svg("path", { d: "M4.9 8.2l2.1 2.1 4.2-4.5", class: "g-knock" }));
      break;
    case "active":
      s.append(ring(), svg("path", { d: "M8 3.5a4.5 4.5 0 0 1 0 9z", class: "g-fill" }));
      break;
    case "ready":
      s.append(ring(), svg("circle", { cx: 8, cy: 8, r: 2.2, class: "g-fill" }));
      break;
    case "waiting":
      s.append(ring(" g-dash"));
      break;
    case "breach":
      s.append(svg("circle", { cx: 8, cy: 8, r: 7, class: "g-fill" }), svg("path", { d: "M8 4.4v4.2M8 11.1h.01", class: "g-knock" }));
      break;
    case "skipped":
    case "dropped":
      s.append(ring(" g-dash"), svg("path", { d: "M5 8h6", class: "g-ring", fill: "none" }));
      break;
    default:
      s.append(ring(" g-dash"), svg("circle", { cx: 8, cy: 8, r: 1.5, class: "g-fill" }));
  }
  return s;
}

export const stateLabel = (state) => STATE_LABEL[state] || state;

/** Glyph and word: "◐ In progress". */
export function stateBadge(state, label = stateLabel(state)) {
  return el("span", { class: "state-badge", "data-state": state }, [glyph(state, 13), label]);
}

/** A row of glyphs, one per node: the shape of a whole view at a glance. */
export function dots(states, { size = 10 } = {}) {
  return el("span", { class: "dots", role: "img", "aria-label": summaryText(countStates(states)), title: summaryText(countStates(states)) }, states.map((s) => glyph(s, size)));
}

/** How a view stands, without numbers: glyphs when they fit, a stacked bar when they don't. */
export function shape(states, { max = 40 } = {}) {
  if (states.length <= max) return dots([...states].sort((x, y) => BAR_ORDER.indexOf(x) - BAR_ORDER.indexOf(y)));
  const bar = stateBar(countStates(states), states.length, { height: 4 });
  bar.classList.add("is-shape");
  bar.title = summaryText(countStates(states));
  return bar;
}

export function legend(states) {
  return el("ul", { class: "legend", "aria-label": "Legend" }, states.map((s) => el("li", {}, [glyph(s, 12), stateLabel(s)])));
}

/* ---------- labels ---------- */

export function badge(text, tone = "neutral") {
  return el("span", { class: "badge", "data-tone": tone }, [text]);
}

/** A short kind marker (concept, lab, test…), set as quiet text. */
export function tag(text) {
  return el("span", { class: "tag", "data-tag": String(text).toLowerCase() }, [text]);
}

export function kbd(text) {
  return el("kbd", {}, [text]);
}

/** Inline key/value pairs: "Branch issue/x · Base b67339f". Long hashes are shortened. */
export function facts(list, { stacked = false } = {}) {
  const short = (v) => (/^[0-9a-f]{12,40}$/i.test(v) ? v.slice(0, 7) : v);
  return el("dl", { class: `facts${stacked ? " is-stacked" : ""}` }, list.map((m) => el("div", { class: "fact" }, [
    el("dt", {}, [m.label]),
    el("dd", {}, m.values
      ? m.values.map((v) => (m.code ? el("code", {}, [v]) : el("span", {}, [v])))
      : [m.code ? el("code", { title: m.value }, [short(m.value)]) : String(m.value)]),
  ])));
}

/* ---------- progress ---------- */

const BAR_ORDER = ["done", "ok", "skipped", "active", "ready", "waiting", "unknown", "breach", "dropped"];
export function countStates(states) {
  const counts = {};
  for (const s of states) counts[s] = (counts[s] || 0) + 1;
  return counts;
}
export const summaryText = (counts) => BAR_ORDER.filter((k) => counts[k]).map((k) => `${counts[k]} ${stateLabel(k).toLowerCase()}`).join(" · ");

/** One thin line: how much is done. */
export function meter(value, total, { label = null } = {}) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return el("div", { class: "meter", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(total), "aria-valuenow": String(value), "aria-label": label || `${value} of ${total}` }, [
    el("i", { style: { width: `${pct}%` } }),
  ]);
}

/** A stacked bar of node states. */
export function stateBar(counts, total, { height = 4 } = {}) {
  const bar = el("div", { class: "state-bar", role: "img", style: { height: `${height}px` }, "aria-label": summaryText(counts) });
  for (const key of BAR_ORDER) {
    if (!counts[key] || !total) continue;
    bar.append(el("i", { "data-state": key, style: { flexGrow: String(counts[key]) }, title: `${counts[key]} ${stateLabel(key)}` }));
  }
  return bar;
}

/** Circular progress with the percentage in the middle. */
export function ring(value, total, { size = 44, stroke = 3 } = {}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = total ? Math.min(1, value / total) : 0;
  const s = svg("svg", { class: "ring", viewBox: `0 0 ${size} ${size}`, width: size, height: size, "aria-hidden": "true" });
  s.append(
    svg("circle", { class: "ring-track", cx: size / 2, cy: size / 2, r, "stroke-width": stroke, fill: "none" }),
    svg("circle", {
      class: "ring-bar", cx: size / 2, cy: size / 2, r, "stroke-width": stroke, fill: "none",
      "stroke-dasharray": `${(c * frac).toFixed(2)} ${c.toFixed(2)}`, "stroke-linecap": "round",
      transform: `rotate(-90 ${size / 2} ${size / 2})`,
    }),
  );
  return el("span", { class: "ring-wrap", role: "img", "aria-label": `${Math.round(frac * 100)} percent`, style: { width: `${size}px`, height: `${size}px` } }, [
    s, el("span", { class: "ring-label" }, [`${Math.round(frac * 100)}`]),
  ]);
}

/** A big number with a caption. */
export function stat({ label, value, hint, tone, href }) {
  return el(href ? "a" : "div", { class: "stat", "data-tone": tone, href }, [
    el("span", { class: "stat-value" }, [String(value)]),
    el("span", { class: "stat-label" }, [label]),
    hint ? el("span", { class: "stat-hint" }, [hint]) : null,
  ]);
}

/** A row of steps along a path: done steps filled, the current one marked. */
export function steps(items, { current = null } = {}) {
  return el("ol", { class: "steps" }, items.map((it) => el("li", {
    "data-state": it.state, "aria-current": it.id === current ? "step" : null, title: `${it.title} · ${stateLabel(it.state)}`,
  }, [el("i"), el("span", {}, [it.title])])));
}

/** Leitner-style boxes: how many items sit at each level. */
export function levels(counts, { label = "Level" } = {}) {
  const max = Math.max(1, ...counts);
  return el("div", { class: "levels", role: "img", "aria-label": `${label}s: ${counts.join(", ")}` }, counts.map((n, i) => el("div", { class: "level" }, [
    el("i", { style: { height: `${Math.max(3, (n / max) * 32)}px` }, "data-empty": String(!n) }),
    el("span", {}, [String(i + 1)]),
  ])));
}

/** Days drawn as small squares, darker with more activity. `days` is [{ date, value }]. */
export function heatStrip(days, { max = null } = {}) {
  const top = max ?? Math.max(1, ...days.map((d) => d.value));
  return el("div", { class: "heat", role: "img", "aria-label": `${days.length} days of activity` }, days.map((d) => el("i", {
    "data-level": String(d.value ? Math.min(4, Math.ceil((d.value / top) * 4)) : 0),
    "data-today": String(d.date === today()),
    title: `${fmtDay(d.date)} · ${d.value}`,
  })));
}

/* ---------- time ---------- */

/** "Due Dec 4", toned by how close it is; the exact distance is in the tooltip. */
export function countdown(date, { done = false } = {}) {
  const d = daysBetween(today(), date);
  const tone = done ? "done" : d < 0 ? "late" : d <= 1 ? "soon" : "ok";
  const text = done ? "Completed" : d < 0 ? `Was due ${fmtDay(date)}` : d === 0 ? "Due today" : `Due ${fmtDay(date)}`;
  const hint = done ? date : d < 0 ? `${plural(-d, "day")} late` : `${plural(d, "day")} left`;
  return el("span", { class: "countdown", "data-tone": tone, title: hint }, [icon("flag", 12), text]);
}

/* ---------- structure ---------- */

export function section(title, body, { aside, id, quiet = false } = {}) {
  if (!body) return null;
  return el("section", { class: `section${quiet ? " is-quiet" : ""}`, id }, [
    title ? el("header", { class: "section-head" }, [el("h2", {}, [title]), aside || null]) : null,
    body,
  ]);
}

/** Tabs that are links (sibling documents, presentations). */
export function tabs(items, { label = "Tabs" } = {}) {
  return el("nav", { class: "tabs-inline", "aria-label": label }, items.map((t) => el("a", {
    class: "tab-inline", href: t.href, "aria-current": t.current ? "page" : null, title: t.title, onclick: t.onclick,
  }, [t.label])));
}

export function crumbs(parts) {
  return el("nav", { class: "crumbs", "aria-label": "Location" }, parts.flatMap((p, i) => [
    i ? el("span", { class: "crumb-sep", "aria-hidden": "true" }, ["/"]) : null,
    p.href ? el("a", { href: p.href }, [p.label]) : el("span", {}, [p.label]),
  ]));
}

/** A one-line, quiet message that can link somewhere. */
export function notice(text, { tone = "neutral", href = null, ic = null } = {}) {
  return el(href ? "a" : "p", { class: "notice", "data-tone": tone, href }, [
    ic ? icon(ic, 14) : null, el("span", {}, [text]), href ? icon("arrowRight", 13) : null,
  ]);
}

/** A short passage set apart: outcomes, goals, definitions. */
export function quote(text, { label = null } = {}) {
  return el("figure", { class: "quote" }, [
    label ? el("figcaption", {}, [label]) : null,
    el("blockquote", {}, [text]),
  ]);
}

/** Text clamped to a few lines that opens on click. */
export function clampText(text, { lines = 2 } = {}) {
  const p = el("p", { class: "clamp", style: { WebkitLineClamp: String(lines) }, tabindex: "0", title: "Show all" }, [text]);
  const toggle = () => p.classList.toggle("is-open");
  p.addEventListener("click", toggle);
  p.addEventListener("keydown", (ev) => { if (ev.key === "Enter") toggle(); });
  return p;
}

/** Pills that link to related nodes. `items` are { title, state, href }. */
export function chips(items) {
  return el("span", { class: "chips" }, items.map((it) => el(it.href ? "a" : "span", {
    class: "chip", href: it.href, title: it.title,
  }, [glyph(it.state || "unknown", 12), el("span", {}, [it.title])])));
}

export function empty(title, text, ic = "sparkle") {
  return el("div", { class: "empty-state" }, [
    el("div", { class: "empty-icon" }, [icon(ic, 20)]),
    el("h2", {}, [title]),
    text ? el("p", {}, [text]) : null,
  ]);
}
