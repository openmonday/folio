import assert from "node:assert/strict";
import test from "node:test";
import { scanWorkspace } from "../src/core/workspace.mjs";
import { builtinLenses, lensProblems } from "../src/engine/load.mjs";
import { markdownSource, pick } from "../src/engine/pick.mjs";
import { makeFolder } from "./helpers.mjs";

const view = (model, id) => model.views.find((v) => v.id === id);

test("pick reads headers, front matter, sections, and falls back through a list", async () => {
  const src = markdownSource("---\ninputs:\n  - a\n  - b\n---\n\n# Title\n\nStatus: done\nBlocked by: x, y\n\nLead text.\n\n## Goal\n\nDo it.\n\n## Checks\n\n- [x] one\n- [ ] two\n", { path: "f/spec.md", dir: "f" });
  assert.equal(await pick("h1", src), "Title");
  assert.equal(await pick("lead", src), "Lead text.");
  assert.equal(await pick({ header: "Status" }, src), "done");
  assert.deepEqual(await pick({ header: "Blocked by", as: "list" }, src), ["x", "y"]);
  assert.deepEqual(await pick({ front: "inputs" }, src), ["a", "b"]);
  assert.equal(await pick({ section: "Goal" }, src), "Do it.");
  assert.deepEqual(await pick({ section: "Checks", take: "checklist" }, src), { done: 1, total: 2 });
  assert.equal(await pick([{ section: "Missing" }, { header: "Status" }], src), "done");
  assert.equal(await pick({ header: "Status", none: ["done"] }, src), null);
});

test("every built-in lens file is valid", async () => {
  for (const lens of await builtinLenses()) assert.deepEqual(lensProblems(lens), [], lens.id);
});

test("module references match by path suffix in either direction", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put("map/three/interface.md", "---\nfiles: [a]\nsince: abc\ninputs:\n  - .ir/map/one\noutputs:\n  - two\n---\n\n# Three\n");
  const model = await scanWorkspace(f.root);
  const nodes = Object.fromEntries(view(model, "modules/map").nodes.map((n) => [n.id, n]));
  assert.deepEqual(nodes.three.deps, ["one"], "a longer reference finds the shorter folder");
  assert.ok(nodes.two.deps.includes("three"), "an output adds the edge on the other end");
  assert.ok(!model.diagnostics.some((d) => /matches no module/.test(d.message)));
});

test("a .unfold.json lens describes a new layout without code", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put(".unfold.json", JSON.stringify({
    disable: ["modules"],
    lenses: [{
      id: "chapters", label: "Chapters", source: "markdown",
      match: { file: "*.md", when: { header: ["Needs"] } },
      view: { per: "folder", presentations: ["outline", "list"] },
      node: {
        id: "stem", title: "h1",
        status: { from: { header: "State" }, default: "todo" },
        deps: { from: { header: "Needs", as: "list", none: ["none"] }, missing: { severity: "warn", message: "{id} needs {ref}" } },
      },
    }],
  }));
  await f.put("book/intro.md", "# Intro\n\nState: done\nNeeds: none\n");
  await f.put("book/middle.md", "# Middle\n\nNeeds: intro\n");
  await f.put("book/end.md", "# End\n\nNeeds: middle, epilogue\n");
  const model = await scanWorkspace(f.root);

  assert.equal(model.views.filter((v) => v.lens === "modules").length, 0, "disabled lenses contribute nothing");
  const book = view(model, "chapters/book");
  const state = Object.fromEntries(book.nodes.map((n) => [n.id, n.state]));
  assert.deepEqual(state, { intro: "done", middle: "ready", end: "waiting" });
  assert.deepEqual(book.presentations, ["outline", "list"]);
  assert.ok(model.diagnostics.some((d) => d.message === "end needs epilogue"));
});

test("legacy lens settings apply only when .unfold.json is absent", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put(".folio.json", JSON.stringify({ disable: ["issues"] }));
  assert.equal(view(await scanWorkspace(f.root), "issues/issues"), undefined);
  await f.put(".unfold.json", "{}");
  assert.ok(view(await scanWorkspace(f.root), "issues/issues"));
});

test("a broken .unfold.json is a diagnostic, and built-in lenses still run", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put(".unfold.json", "{ nope");
  const model = await scanWorkspace(f.root);
  assert.ok(model.diagnostics.some((d) => d.path === ".unfold.json" && d.severity === "error"));
  assert.ok(view(model, "issues/issues"));
});
