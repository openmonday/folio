/* Table presentation: every node as a row, sortable by any column. Columns
 * come from the data: group, day, and tag only appear when some node has one,
 * and each meta label with a single value becomes a column too. */
import { el, icon } from "../dom.js";
import { itemControl } from "./item.js";
import { glyph, stateLabel } from "../ui/components.js";
import { fmtDay } from "../util.js";

const sorts = new Map();
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function columns(view, ctx) {
  const has = (k) => view.nodes.some((n) => n[k]);
  const metaLabels = [...new Set(view.nodes.flatMap((n) => n.meta.filter((m) => m.value != null && !["Day", "Module"].includes(m.label)).map((m) => m.label)))];
  return [
    { key: "title", label: "Title", get: (n) => n.title, cell: (n) => itemControl(view, n, ctx, { class: "tbl-title", title: stateLabel(n.state) }, [glyph(n.state, 14), n.title]) },
    has("group") ? { key: "group", label: "Group", get: (n) => n.group || "", cell: (n) => n.group || "" } : null,
    has("day") ? { key: "day", label: "Day", get: (n) => n.day || "", cell: (n) => (n.day ? fmtDay(n.day) : "") } : null,
    has("tag") ? { key: "tag", label: "Kind", get: (n) => n.tag || "", cell: (n) => n.tag || "" } : null,
    { key: "deps", label: "Needs", get: (n) => n.deps.length, cell: (n) => (n.deps.length ? String(n.deps.length) : "—"), num: true },
    ...metaLabels.slice(0, 2).map((label) => ({
      key: `meta:${label}`, label,
      get: (n) => n.meta.find((m) => m.label === label)?.value || "",
      cell: (n) => { const m = n.meta.find((x) => x.label === label); return m ? (m.code ? el("code", {}, [String(m.value).slice(0, 12)]) : m.value) : ""; },
    })),
  ].filter(Boolean);
}

export function renderTable(view, ctx) {
  const cols = columns(view, ctx);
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
      "data-state": n.state,
    }, cols.map((c) => el("td", { class: c.num ? "is-num" : null }, [c.cell(n)]))))),
  ]));
  return wrap;
}
