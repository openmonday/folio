import assert from "node:assert/strict";
import test from "node:test";
import { scanWorkspace } from "../src/core/workspace.mjs";
import { siblingsOf } from "../public/js/model.js";
import { overviewDocuments } from "../public/js/views/overview.js";
import { chooseMode } from "../public/js/views/view.js";
import { makeFolder } from "./helpers.mjs";

test("a plain library includes nested files beyond the recent slice, newest first and pins only once", () => {
  const files = Array.from({ length: 20 }, (_, i) => ({ type: "file", path: `notes/${i}.markdown`, mtime: i }));
  const readme = { type: "file", path: "README.md", mtime: 21 };
  const model = {
    tree: [readme, { type: "dir", children: files }], views: [],
    pins: [{ path: readme.path, label: "README" }], recent: [readme, files.at(-1)],
  };
  assert.deepEqual(overviewDocuments(model), { pins: model.pins, files: [...files].reverse() });
  assert.deepEqual(overviewDocuments({ ...model, views: [{}] }), { pins: model.pins, files: [files.at(-1)] });
  assert.deepEqual(overviewDocuments({ ...model, tree: [], pins: [] }), { pins: [], files: [] });
});

test("the article pager follows companion tabs, not alphabetical filenames", async (t) => {
  const folder = await makeFolder();
  t.after(folder.cleanup);
  const model = await scanWorkspace(folder.root);
  const node = model.views.find((v) => v.id === "issues/issues").nodes[0];
  const [spec, research] = node.docs;
  assert.equal(spec.label, "Spec");
  assert.deepEqual(siblingsOf(spec.path, node), { prev: null, next: research });
  assert.deepEqual(siblingsOf(research.path, node), { prev: spec, next: null });
});

test("a narrow screen defaults to compact, but honors an explicit presentation link", (t) => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => null } });
  globalThis.matchMedia = () => ({ matches: true });
  t.after(() => {
    delete globalThis.matchMedia;
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else delete globalThis.localStorage;
  });
  const view = { id: "custom/test", presentations: ["graph", "outline"] };
  assert.equal(chooseMode(view, null), "outline");
  assert.equal(chooseMode(view, "graph"), "graph");
  assert.equal(chooseMode(view, "unknown"), "outline");
});
