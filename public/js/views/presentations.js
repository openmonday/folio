/* Presentations by name. A lens file lists the ones its views offer
 * (`view.presentations`); the page never asks which lens a view came from.
 * Every presentation takes (view, ctx) and returns a node, where ctx is
 * { selected, justDone, onSelect, width, height }. */
import { renderBoard } from "./board.js";
import { renderCards } from "./cards.js";
import { renderGraph } from "./graph.js";
import { renderList } from "./list.js";
import { renderOutline } from "./outline.js";
import { renderSchedule } from "./schedule.js";
import { renderTable } from "./table.js";

export const PRESENTATIONS = {
  graph: { label: "Graph", icon: "graph", render: renderGraph, sized: true, wide: true },
  board: { label: "Board", icon: "columns", render: renderBoard, wide: true },
  list: { label: "List", icon: "list", render: renderList },
  outline: { label: "Outline", icon: "outline", render: renderOutline, compact: true },
  table: { label: "Table", icon: "table", render: renderTable },
  cards: { label: "Cards", icon: "grid", render: renderCards },
  schedule: { label: "Schedule", icon: "calendar", render: renderSchedule },
};

export const known = (name) => Object.hasOwn(PRESENTATIONS, name);
