/* Schedule presentation: one row per day across the view's range, with the
 * nodes planned for the day and the items that fall due on it. */
import { el, icon } from "../dom.js";
import { itemControl } from "./item.js";
import { glyph, tag } from "../ui/components.js";
import { addDays, daysBetween, fmtDay, plural, today, weekday } from "../util.js";

const FINISHED = new Set(["done", "skipped", "dropped"]);

function unitChip(view, node, ctx, overdue = false) {
  return itemControl(view, node, ctx, {
    class: `sched-unit${overdue ? " is-overdue" : ""}`,
    title: node.summary || node.title,
  }, [
    glyph(node.state, 14),
    el("span", { class: "sched-title" }, [node.title]),
    node.tag ? tag(node.tag) : null,
  ]);
}

function dueChip(view, item, node, ctx) {
  return itemControl(view, node, ctx, { class: "sched-due", title: `Review · level ${item.level}` }, [
    icon("repeat", 13), el("span", {}, [node.title]),
  ]);
}

export function renderSchedule(view, ctx) {
  const now = today();
  const days = view.nodes.map((n) => n.day).filter(Boolean).sort();
  if (!days.length) return el("p", { class: "muted pad" }, ["Nothing has a day yet."]);
  const start = view.range?.start && view.range.start < days[0] ? view.range.start : days[0];
  const last = days[days.length - 1];
  const end = view.range?.end && view.range.end > last ? view.range.end : last;
  const dueByDay = new Map();
  for (const item of view.due || []) {
    if (!dueByDay.has(item.due)) dueByDay.set(item.due, []);
    dueByDay.get(item.due).push(item);
  }
  const lastDue = Math.max(0, ...[...dueByDay.keys()].map((d) => daysBetween(end, d)));
  const span = Math.min(daysBetween(start, end) + Math.min(lastDue, 14), 120);

  const rows = [];
  for (let i = 0; i <= span; i += 1) {
    const date = addDays(start, i);
    const units = view.nodes.filter((n) => n.day === date);
    const due = dueByDay.get(date) || [];
    const isToday = date === now;
    rows.push(el("li", { class: `sched-day${isToday ? " is-today" : ""}${date < now ? " is-past" : ""}${!units.length && !due.length ? " is-empty" : ""}` }, [
      el("div", { class: "sched-date" }, [
        el("span", { class: "sched-num" }, [fmtDay(date)]),
        el("span", { class: "sched-rel" }, [isToday ? "Today" : weekday(date)]),
        date === view.range?.end ? el("span", { class: "sched-flag" }, [icon("flag", 11), "Deadline"]) : null,
      ]),
      el("div", { class: "sched-units" }, [
        ...units.map((n) => unitChip(view, n, ctx, date < now && !FINISHED.has(n.state))),
        ...due.map((item) => {
          const node = view.nodes.find((n) => n.id === item.node);
          return node ? dueChip(view, item, node, ctx) : null;
        }),
      ]),
    ]));
  }
  const loose = view.nodes.filter((n) => !n.day);
  return el("div", { class: "schedule-view" }, [
    el("ol", { class: "sched" }, rows),
    loose.length ? el("section", { class: "sched-loose" }, [
      el("h3", { class: "group-label" }, [`Unscheduled · ${plural(loose.length, view.noun[0], view.noun[1])}`]),
      el("div", { class: "sched-units" }, loose.map((n) => unitChip(view, n, ctx))),
    ]) : null,
  ]);
}
