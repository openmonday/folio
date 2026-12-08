import assert from "node:assert/strict";
import test from "node:test";
import { layoutGraph } from "../public/js/graph/layout.js";

function layout(t, nodes) {
  const stub = (name, value) => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    });
  };
  stub("document", {
    body: {},
    createElement: () => ({
      getContext: () => ({ measureText: (text) => ({ width: text.length * 7 }) }),
    }),
  });
  stub("getComputedStyle", () => ({ getPropertyValue: () => "sans-serif" }));
  return layoutGraph(nodes, 800, 400);
}

test("dependency layout preserves opaque IDs and node references, using numeric order within a column", (t) => {
  const basics = { id: "syntax", order: 2, title: "Syntax", dependencies: [], path: "syntax.md" };
  const setup = { id: "setup", order: 10, title: "Setup", dependencies: [] };
  const zeroPadded = { id: "02", order: 12, title: "An opaque ID", dependencies: [] };
  const result = layout(t, [zeroPadded, setup, basics]);

  assert.deepEqual(result.layers.map((layer) => layer.map((item) => item.id)), [["syntax", "setup", "02"]]);
  assert.equal(result.items.get("syntax").node, basics);
  assert.equal(result.items.get("02").node, zeroPadded);
});

test("dependency layout uses satisfaction per edge and supplied labels only on long edges", (t) => {
  const nodes = [
    { id: "intro", order: 1, title: "Intro", dependencies: [], busLabel: "after 01" },
    { id: "functions", order: 2, title: "Functions", dependencies: [{ id: "intro", satisfied: false }] },
    { id: "closures", order: 3, title: "Closures", dependencies: [
      { id: "functions", satisfied: true }, { id: "intro", satisfied: true },
    ] },
    { id: "practice", order: 4, title: "Practice", dependencies: [
      { id: "closures", satisfied: false }, { id: "functions", satisfied: false },
      { id: "missing", satisfied: true },
    ] },
  ];
  const result = layout(t, nodes);

  assert.deepEqual(result.layers.map((layer) => layer.map((item) => item.id)), nodes.map(({ id }) => [id]));
  assert.deepEqual(result.edges.map(({ from, to, satisfied, adjacent, label }) => [from, to, satisfied, adjacent, label?.text]), [
    ["intro", "functions", false, true, undefined],
    ["functions", "closures", true, true, undefined],
    ["intro", "closures", true, false, "after 01"],
    ["closures", "practice", false, true, undefined],
    ["functions", "practice", false, false, undefined],
  ]);
  for (const edge of result.edges) assert.match(edge.d, /^M[\d.]+,[\d.]+/);
});

test("dependency layout keeps disconnected branches compact when another root fans out", (t) => {
  const nodes = [
    { id: "root", order: 1, title: "Foundations", dependencies: [] },
    { id: "c1", order: 2, title: "Child 1", dependencies: [{ id: "root", satisfied: true }] },
    { id: "c2", order: 3, title: "Child 2", dependencies: [{ id: "root", satisfied: true }] },
    { id: "c3", order: 4, title: "Child 3", dependencies: [{ id: "root", satisfied: true }] },
    { id: "c4", order: 5, title: "Child 4", dependencies: [{ id: "root", satisfied: true }] },
    { id: "c5", order: 6, title: "Child 5", dependencies: [{ id: "root", satisfied: true }] },
    { id: "solo", order: 7, title: "Digital Signatures", dependencies: [] },
    { id: "p1", order: 8, title: "Sensors", dependencies: [] },
    { id: "p2", order: 9, title: "AI Security", dependencies: [{ id: "p1", satisfied: false }] },
    { id: "p3", order: 10, title: "LLM Security", dependencies: [{ id: "p2", satisfied: false }] },
    { id: "exam", order: 11, title: "Final Exam", dependencies: [
      { id: "solo", satisfied: false },
      { id: "p3", satisfied: false },
    ] },
  ];
  const result = layout(t, nodes);

  // Check that no adjacent pair in any layer has a runaway vertical gap,
  // and that total height stays proportional to the tallest column (6 rows).
  const ys = [...result.items.values()].map((it) => it.y);
  const span = Math.max(...ys) - Math.min(...ys);
  assert.ok(span < 700, `expected compact vertical span (< 700px), got ${span}px`);
  for (const layer of result.layers) {
    for (let i = 1; i < layer.length; i++) {
      assert.ok(layer[i].y - layer[i - 1].y >= layer[i].h, "nodes must not overlap");
    }
  }
});
