import assert from "node:assert/strict";
import test from "node:test";
import { href, parseHash } from "../public/js/router.js";

test("the hash names the view on screen, so every view is bookmarkable", () => {
  assert.deepEqual(parseHash(""), { name: "overview" });
  assert.deepEqual(parseHash("#/"), { name: "overview" });
  assert.deepEqual(parseHash("#/doc/guides/install.md"), { name: "doc", path: "guides/install.md" });
  assert.deepEqual(parseHash("#/issues"), { name: "lens", lens: "issues" });
  assert.deepEqual(parseHash("#/plans/python?v=list"), {
    name: "view", lens: "plans", slug: "python", node: null, mode: "list",
  });
  assert.deepEqual(parseHash("#/plans/python/loops"), {
    name: "view", lens: "plans", slug: "python", node: "loops", mode: null,
  });
});

test("encoded document paths round-trip through href and parseHash", () => {
  const path = "notes/a # b.md";
  assert.equal(href.doc(path), "#/doc/notes/a%20%23%20b.md");
  assert.deepEqual(parseHash(href.doc(path)), { name: "doc", path });
});

test("view links keep the node and presentation", () => {
  const view = { lens: "issues", slug: "issues" };
  assert.equal(href.view(view, "demo", "graph"), "#/issues/issues/demo?v=graph");
  assert.equal(href.view(view), "#/issues/issues");
});

test("opening an item reads the first document, while inspection stays in the view", () => {
  const view = { lens: "custom", slug: "reading" };
  const node = { id: "part/one", docs: [{ path: "notes/one #1.md" }, { path: "extra.md" }] };
  assert.equal(href.item(view, node, "graph"), "#/doc/notes/one%20%231.md");
  assert.equal(href.view(view, node.id, "graph"), "#/custom/reading/part/one?v=graph");
  assert.equal(href.item(view, { ...node, docs: [] }, "graph"), href.view(view, node.id, "graph"));
});
