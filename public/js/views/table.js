/* Table presentation: every node as a row, sortable by any column. Columns
 * come from the data: group, day, and tag only appear when some node has one,
 * and each meta label with a single value becomes a column too. */
import { el, icon } from "../dom.js";
import { glyph, stateLabel } from "../ui/components.js";
import { fmtDay } from "../util.js";

const sorts = new Map();
const STATE_RANK = ["active", "ready", "waiting", "unknown", "breach", "ok", "done", "skipped", "dropped"];
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function columns(view) {
  const has = (k) => view.nodes.some((n) => n[k]);
  const metaLabels = [...new Set(view.nodes.flatMap((n) => n.meta.filter((m) => m.value != null && !["Day", "Module"].includes(m.label)).map((m) => m.label)))];
  return [
    { key: "title", label: "Title", get: (n) => n.title, cell: (n) => el("span", { class: "tbl-title" }, [glyph(n.state, 13), n.title]) },
    { key: "state", label: "State", get: (n) => STATE_RANK.indexOf(n.state), cell: (n) => stateLabel(n.state) },
    has("group") ? { key: "group", label: "Group", get: (n) => n.group || "", cell: (n) => n.group || "" } : null,
    has("day") ? { key: "day", label: "Day", get: (n) => n.day || "", cell: (n) => (n.day ? fmtDay(n.day) : "") } : null,
    has("tag") ? { key: "tag", label: "Kind", get: (n) => n.tag || "", cell: (n) => n.tag || "" } : null,
    { key: "deps", label: "Needs", get: (n) => n.deps.length, cell: (n) => (n.deps.length ? String(n.deps.length) : ""), num: true },
    ...metaLabels.slice(0, 2).map((label) => ({
      key: `meta:${label}`, label,
      get: (n) => n.meta.find((m) => m.label === label)?.value || "",
      cell: (n) => { const m = n.meta.find((x) => x.label === label); return m ? (m.code ? el("code", {}, [String(m.value).slice(0, 12)]) : m.value) : ""; },
    })),
  ].filter(Boolean);
}

export function renderTable(view, ctx) {
  const cols = columns(view);
  const sort = sorts.get(view.id) || { key: "title", dir: 1 };
  const col = cols.find((c) => c.key === sort.key) || cols[0];
  const rows = [...view.nodes].sort((a, b) => {
    const x = col.get(a);
    const y = col.get(b);
    return (typeof x === "number" ? x - y : collator.compare(x, y)) * sort.dir;
  });
  const wrap = el("div", { class: "table-view" });
  const draw = () => wrap.replaceWith(renderTable(view, ctx));
  wrap.append(el("table", { class: "tbl" }, [
    el("thead", {}, [el("tr", {}, cols.map((c) => el("th", {
      class: c.num ? "is-num" : null, "aria-sort": c.key === sort.key ? (sort.dir > 0 ? "ascending" : "descending") : null,
    }, [el("button", {
      type: "button",
      onclick: () => { sorts.set(view.id, { key: c.key, dir: c.key === sort.key ? -sort.dir : 1 }); draw(); },
    }, [c.label, c.key === sort.key ? icon(sort.dir > 0 ? "chevronDown" : "chevronUp", 12) : null])])))]),
    el("tbody", {}, rows.map((n) => el("tr", {
      class: `${ctx.selected === n.id ? "is-selected" : ""}`, "data-state": n.state, tabindex: "0",
      onclick: () => ctx.onSelect(n.id),
      onkeydown: (ev) => { if (ev.key === "Enter") ctx.onSelect(n.id); },
    }, cols.map((c) => el("td", { class: c.num ? "is-num" : null }, [c.cell(n)]))))),
  ]));
  return wrap;
}
