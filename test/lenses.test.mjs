import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { scanWorkspace } from "../src/core/workspace.mjs";
import { makeFolder, plan, SPEC_MD, unit } from "./helpers.mjs";

const view = (model, id) => model.views.find((v) => v.id === id);
const byId = (nodes) => Object.fromEntries(nodes.map((n) => [n.id, n]));

test("issues: a spec with Status and Blocked by lines becomes a node, companions are attached", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  const model = await scanWorkspace(f.root);
  const issues = view(model, "issues/issues");

  assert.equal(issues.path, "issues");
  assert.equal(issues.nodes.length, 1);
  const demo = issues.nodes[0];
  assert.equal(demo.id, "demo");
  assert.equal(demo.title, "Demo");
  assert.equal(demo.state, "ready");
  assert.deepEqual(demo.docs.map((d) => d.role), ["spec", "research"]);
  assert.deepEqual(demo.badges, [{ text: "1/2 checks", tone: "neutral" }]);
  assert.deepEqual(model.docs["issues/demo/research.md"], [
    { role: "research", label: "Research", view: "issues/issues", node: "demo" },
  ]);
});

test("issues: blocked issues wait for their blockers, and dropped blockers never satisfy", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  const spec = (status, blocked) => `# ${status}\n\nStatus: ${status}\nBlocked by: ${blocked}\n`;
  await f.put("issues/first/spec.md", spec("done", "None"));
  await f.put("issues/second/spec.md", spec("pending", "first"));
  await f.put("issues/third/spec.md", spec("pending", "gone"));
  await f.put("issues/fourth/spec.md", spec("pending", "fifth"));
  await f.put("issues/fifth/spec.md", spec("dropped", "None"));
  await f.put("issues/sixth/spec.md", spec("pending", "fifth"));
  const model = await scanWorkspace(f.root);
  const nodes = byId(view(model, "issues/issues").nodes);

  assert.equal(nodes.first.state, "done");
  assert.equal(nodes.second.state, "ready", "a done blocker unblocks its dependent");
  assert.equal(nodes.third.state, "waiting", "a blocker that does not exist never counts as done");
  assert.equal(nodes.fourth.state, "waiting");
  assert.equal(nodes.fifth.state, "dropped");
  assert.equal(nodes.sixth.state, "waiting", "a dropped blocker never satisfies a dependency");
  assert.match(
    model.diagnostics.map((d) => d.message).join("\n"),
    /blocked by "gone", which is not an issue/,
  );
});

test("issues: a spec without Status or Blocked by is not an issue, and a bad Status is an error", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put("notes/plain/spec.md", "# Just a spec\n\nNothing structured here.\n");
  await f.put("issues/broken/spec.md", SPEC_MD.replace("Status: pending", "Status: maybe"));
  const model = await scanWorkspace(f.root);

  assert.deepEqual(view(model, "issues/issues").nodes.map((n) => n.id), ["broken", "demo"], "the valid fixture issue is still found");
  const error = model.diagnostics.find((d) => d.path === "issues/broken/spec.md");
  assert.equal(error.severity, "error");
  assert.match(error.message, /one Status line/);
});

test("issues: a dependency cycle is reported as an error", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put("issues/a/spec.md", "# A\n\nStatus: pending\nBlocked by: b\n");
  await f.put("issues/b/spec.md", "# B\n\nStatus: pending\nBlocked by: a\n");
  const model = await scanWorkspace(f.root);
  const cycle = model.diagnostics.find((d) => /dependency cycle/.test(d.message));
  assert.equal(cycle.severity, "error");
});

test("modules: a folder with interface.md is a module; inputs and outputs form one edge set", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  const model = await scanWorkspace(f.root);
  const map = view(model, "modules/map");
  const nodes = byId(map.nodes);

  assert.equal(map.path, "map");
  assert.equal(nodes.one.title, "One");
  assert.equal(nodes.one.summary, "Does one thing.");
  assert.deepEqual(nodes.one.deps, ["two"]);
  assert.deepEqual(nodes.two.deps, [], "the edge is recorded once, on the reader");
  assert.deepEqual(nodes.one.meta, [
    { label: "Since", value: "0123456", code: true },
    { label: "Files", values: ["src/one.mjs"], code: true },
  ]);
  assert.match(nodes.one.badges.map((b) => b.text).join(" "), /1 interface entry/);
  assert.match(nodes.one.badges.map((b) => b.text).join(" "), /1 rule/);
  assert.ok(model.diagnostics.some((d) => d.path === "map/two/interface.md" && /lists no files/.test(d.message)));
});

test("modules: an input that matches no module is a warning, not an error", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put("map/three/interface.md", "---\nfiles:\n  - a.mjs\nsince: abc\ninputs:\n  - nowhere\n---\n\n# Three\n");
  const model = await scanWorkspace(f.root);
  const warning = model.diagnostics.find((d) => /input "nowhere" matches no module/.test(d.message));
  assert.equal(warning.severity, "warn");
});

test("breaches in rules.md make a module report a breach", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put("map/one/rules.md", "# Rules\n\n## Rules\n\n- Keep it pure.\n\n## Breaches\n\n- Calls the network.\n");
  const model = await scanWorkspace(f.root);
  const one = byId(view(model, "modules/map").nodes).one;
  assert.equal(one.status, "breach");
  assert.deepEqual(one.lists.find((l) => l.label === "Breaches")?.items, ["Calls the network."]);
});

test("plans: a JSON file with units becomes a graph with ready, waiting, and done states", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put("learn/python/roadmap.json", plan([
    unit("intro", "done"),
    unit("loops", "planned", ["intro"]),
    unit("classes", "planned", ["loops"]),
  ]));
  await f.put("learn/python/intro.md", "# Intro\n");
  const model = await scanWorkspace(f.root);
  const plans = view(model, "plans/python");
  const nodes = byId(plans.nodes);

  assert.equal(plans.title, "Plan");
  assert.equal(nodes.intro.state, "done");
  assert.equal(nodes.loops.state, "ready");
  assert.equal(nodes.classes.state, "waiting");
  assert.deepEqual(plans.summary, {
    total: 3, counts: { done: 1, ready: 1, waiting: 1 }, done: 1, skipped: 0,
  });
  assert.deepEqual(plans.presentations, ["graph", "list", "outline"], "no schedule without days");
  assert.equal(model.docs["learn/python/intro.md"][0].node, "intro", "a done unit's note is linked");
});

test("plans: duplicate slugs, missing prerequisites, and cycles are reported", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put("learn/bad/roadmap.json", plan([
    unit("a", "planned", ["ghost"]),
    unit("a", "planned"),
    unit("b", "planned", ["c"]),
    unit("c", "planned", ["b"]),
  ]));
  const model = await scanWorkspace(f.root);
  const messages = model.diagnostics.map((d) => d.message);
  assert.ok(messages.some((m) => /duplicate slug/.test(m)));
  assert.ok(messages.some((m) => /requires "ghost", which is not in this plan/.test(m)));
  assert.ok(messages.some((m) => /dependency cycle/.test(m)));
});

test("plans: a file that only mentions the keys, or has no valid units, is ignored", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put("data/numbers.json", JSON.stringify({ units: [1, 2, 3] }));
  await f.put("data/notes.json", JSON.stringify({ hello: "units" }));
  await f.put("data/broken.json", "{not json");
  const model = await scanWorkspace(f.root);
  assert.equal(model.views.filter((v) => v.lens === "plans").length, 0);
});

test("pins surface well-known files near the root, and an empty folder still scans", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put("README.md", "# Readme\n");
  await f.put("deep/a/b/c/d/AGENTS.md", "# Deep\n");
  const model = await scanWorkspace(f.root);
  assert.deepEqual(model.pins.map((p) => p.label), ["Glossary", "README"]);
  assert.ok(!model.pins.some((p) => p.path.includes("deep/")), "pins deeper than three levels are not surfaced");

  const empty = await mkdtemp(path.join(os.tmpdir(), "unfold-empty-"));
  t.after(() => rm(empty, { recursive: true, force: true }));
  const scanned = await scanWorkspace(empty);
  assert.equal(scanned.views.length, 0);
  assert.equal(scanned.docCount, 0);
});
