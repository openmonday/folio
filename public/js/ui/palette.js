/* Command palette: jump to any view, node, or document by typing. */
import { el, icon } from "../dom.js";
import { href } from "../router.js";
import { flatDocs, lensGroups, views } from "../model.js";
import { glyph } from "./components.js";

let overlay = null;
let input = null;
let listEl = null;
let items = [];
let active = 0;
let returnFocus = null;

/** Subsequence match with bonuses for word starts and runs; null when it does not match. */
export function fuzzy(query, text) {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (!q) return { score: 0, marks: [] };
  const direct = t.indexOf(q);
  if (direct !== -1) {
    return { score: 1000 - direct - t.length * 0.1 + (direct === 0 ? 50 : 0), marks: [[direct, direct + q.length]] };
  }
  let ti = 0;
  let score = 0;
  let run = 0;
  const marks = [];
  for (const ch of q) {
    const at = t.indexOf(ch, ti);
    if (at === -1) return null;
    const boundary = at === 0 || /[\s/_.-]/.test(t[at - 1]);
    run = at === ti && marks.length ? run + 1 : 0;
    score += 10 + run * 8 + (boundary ? 12 : 0) - Math.min(8, at - ti);
    const last = marks[marks.length - 1];
    if (last && last[1] === at) last[1] = at + 1; else marks.push([at, at + 1]);
    ti = at + 1;
  }
  return { score, marks };
}

function highlight(text, marks) {
  if (!marks?.length) return [text];
  const out = [];
  let at = 0;
  for (const [a, b] of marks) {
    if (a > at) out.push(text.slice(at, a));
    out.push(el("mark", {}, [text.slice(a, b)]));
    at = b;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

function candidates() {
  const out = [{ kind: "page", title: "Overview", hint: "Documents and views", hash: href.overview(), ic: "home", group: "Go to" }];
  for (const g of lensGroups()) {
    for (const v of g.views) {
      out.push({ kind: "page", title: v.title, hint: g.label, hash: href.view(v), ic: "layers", group: "Go to" });
    }
  }
  out.push({ kind: "page", title: "Components", hint: "Every presentation and block a lens file can use", hash: href.gallery(), ic: "grid", group: "Go to", late: true });
  for (const v of views()) {
    for (const n of v.nodes) {
      out.push({ kind: "node", title: n.title, hint: `${v.title} · ${n.id}`, hash: href.item(v, n), state: n.state, group: "Items", extra: n.summary || "" });
    }
  }
  for (const d of flatDocs()) {
    out.push({ kind: "doc", title: d.name.replace(/\.(md|markdown)$/i, ""), hint: d.path, hash: href.doc(d.path), ic: "file", group: "Documents" });
  }
  return out;
}

function search(q) {
  const all = candidates();
  if (!q) return all.filter((c) => c.kind === "page" && !c.late)
    .concat(all.filter((c) => c.kind === "doc").slice(0, 8));
  const scored = [];
  for (const c of all) {
    const a = fuzzy(q, c.title);
    const b = c.kind === "doc" ? fuzzy(q, c.hint) : null;
    const best = a && b ? (a.score >= b.score * 0.8 ? a : b) : a || b;
    if (!best) continue;
    scored.push({ ...c, marks: best === a ? a.marks : [], score: best.score + (c.kind === "page" ? 40 : c.kind === "node" ? 15 : 0) });
  }
  // A filename and an item title can both match the same destination.
  const seen = new Set();
  return scored.sort((x, y) => y.score - x.score).filter(({ hash }) => {
    if (seen.has(hash)) return false;
    seen.add(hash);
    return true;
  }).slice(0, 40);
}

function row(item, i) {
  return el("li", {
    class: "pal-item", role: "option", "data-i": String(i), "aria-selected": String(i === active),
    onmousemove: () => select(i, false),
    onclick: () => choose(i),
  }, [
    item.kind === "node" ? glyph(item.state, 15) : icon(item.ic, 15),
    el("span", { class: "pal-text" }, [
      el("span", { class: "pal-title" }, highlight(item.title, item.marks)),
      el("span", { class: "pal-hint" }, [item.hint]),
    ]),
  ]);
}

function renderList() {
  const frag = [];
  let last = null;
  items.forEach((item, i) => {
    if (item.group !== last) { frag.push(el("li", { class: "pal-group", role: "presentation" }, [item.group])); last = item.group; }
    frag.push(row(item, i));
  });
  listEl.replaceChildren(...(items.length ? frag : [el("li", { class: "pal-none" }, ["Nothing matches that."])]));
}

function select(i, scroll = true) {
  if (i === active && !scroll) return;
  active = Math.max(0, Math.min(items.length - 1, i));
  listEl.querySelectorAll(".pal-item").forEach((n) => n.setAttribute("aria-selected", String(Number(n.dataset.i) === active)));
  if (scroll) listEl.querySelector(`.pal-item[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
}

function choose(i) {
  const item = items[i];
  if (!item) return;
  close();
  location.hash = item.hash;
}

function update() {
  items = search(input.value.trim());
  active = 0;
  renderList();
}

export function openPalette() {
  if (overlay) return;
  returnFocus = document.activeElement;
  input = el("input", { type: "text", class: "pal-input", placeholder: "Search documents, items, and views…", spellcheck: "false", autocomplete: "off", "aria-label": "Search" });
  listEl = el("ul", { class: "pal-list", role: "listbox" });
  overlay = el("div", { class: "palette", role: "dialog", "aria-modal": "true", "aria-label": "Search" }, [
    el("div", { class: "pal-backdrop", onclick: close }),
    el("div", { class: "pal-box" }, [
      el("div", { class: "pal-bar" }, [icon("search", 16), input, el("kbd", {}, ["esc"])]),
      listEl,
      el("div", { class: "pal-foot" }, [el("span", {}, [el("kbd", {}, ["↑"]), el("kbd", {}, ["↓"]), " move"]), el("span", {}, [el("kbd", {}, ["↵"]), " open"])]),
    ]),
  ]);
  input.addEventListener("input", update);
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown") { ev.preventDefault(); select(active + 1); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); select(active - 1); }
    else if (ev.key === "Enter") { ev.preventDefault(); choose(active); }
    else if (ev.key === "Escape") { ev.preventDefault(); close(); }
  });
  document.body.append(overlay);
  update();
  input.focus();
}

export function close() {
  overlay?.remove();
  overlay = null;
  returnFocus?.focus?.();
}

export const paletteOpen = () => Boolean(overlay);
