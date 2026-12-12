import assert from "node:assert/strict";
import test from "node:test";
import { scanWorkspace } from "../src/core/workspace.mjs";
import { makeFolder } from "./helpers.mjs";

test("sequences lens detects prev/next chains in a folder and orders nodes", async (t) => {
  const { root, put, cleanup } = await makeFolder("unfold-seq-");
  t.after(cleanup);
  await put("math/gf28/01-why.md", "---\nnext: 02-add.md\n---\n\n# Why GF(2^8)\n\nBody.\n");
  await put("math/gf28/02-add.md", "---\nprev: 01-why.md\nnext: 03-mul.md\n---\n\n# Addition: XOR\n\nBody.\n");
  await put("math/gf28/03-mul.md", "---\nprev: 02-add.md\n---\n\n# Multiplication\n\nBody.\n");
  await put("math/gf28/readme.md", "# Plain note\n\nNo prev or next.\n");

  const model = await scanWorkspace(root);
  const seqViews = model.views.filter((v) => v.lens === "sequences");
  assert.equal(seqViews.length, 1);
  const view = seqViews[0];
  assert.deepEqual(view.article, ["stepper", "checks", "review"]);
  assert.deepEqual(
    view.nodes.map((n) => n.docs[0].path),
    ["math/gf28/01-why.md", "math/gf28/02-add.md", "math/gf28/03-mul.md"],
  );
  assert.equal(view.nodes[1].title, "Addition: XOR");
  assert.equal(model.docs["math/gf28/02-add.md"]?.[0]?.view, view.id);
  assert.equal(model.docs["math/gf28/readme.md"], undefined);
});

test("sequences lens fills symmetric edges when only next is declared", async (t) => {
  const { root, put, cleanup } = await makeFolder("unfold-seq-sym-");
  t.after(cleanup);
  await put("walkthrough/b.md", "---\nnext: a\n---\n\n# First\n");
  await put("walkthrough/a.md", "---\nnext: null\n---\n\n# Second\n");

  const model = await scanWorkspace(root);
  const seqViews = model.views.filter((v) => v.lens === "sequences");
  assert.equal(seqViews.length, 1);
  assert.deepEqual(
    seqViews[0].nodes.map((n) => n.docs[0].path),
    ["walkthrough/b.md", "walkthrough/a.md"],
  );
});

test("sequences lens ignores a lone file without a second linked section", async (t) => {
  const { root, put, cleanup } = await makeFolder("unfold-seq-one-");
  t.after(cleanup);
  await put("solo/only.md", "---\nnext: null\n---\n\n# Solo\n");

  const model = await scanWorkspace(root);
  assert.equal(model.views.filter((v) => v.lens === "sequences").length, 0);
});
