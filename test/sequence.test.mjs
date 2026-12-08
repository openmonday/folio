import assert from "node:assert/strict";
import test from "node:test";
import { scanWorkspace } from "../src/core/workspace.mjs";
import { makeFolder } from "./helpers.mjs";

test("document sequences are detected from prev/next front matter without a mode flag", async (t) => {
  const { root, put, cleanup } = await makeFolder("folio-seq-");
  t.after(cleanup);
  await put("math/gf28/01-why.md", "---\nnext: 02-add.md\n---\n\n# Why GF(2^8)\n\nBody.\n");
  await put("math/gf28/02-add.md", "---\nprev: 01-why.md\nnext: 03-mul.md\n---\n\n# Addition: XOR\n\nBody.\n");
  await put("math/gf28/03-mul.md", "---\nprev: 02-add.md\n---\n\n# Multiplication\n\nBody.\n");
  await put("math/gf28/readme.md", "# Plain note\n\nNo prev or next.\n");

  const model = await scanWorkspace(root);
  assert.equal(model.sequences.list.length, 1);
  const seq = model.sequences.list[0];
  assert.deepEqual(
    seq.items.map((i) => i.path),
    ["math/gf28/01-why.md", "math/gf28/02-add.md", "math/gf28/03-mul.md"],
  );
  assert.equal(seq.items[1].short, "Addition");
  assert.equal(model.sequences.byPath["math/gf28/02-add.md"].index, 1);
  assert.equal(model.sequences.byPath["math/gf28/readme.md"], undefined);
});

test("document sequences fill symmetric edges when only next is declared", async (t) => {
  const { root, put, cleanup } = await makeFolder("folio-seq-sym-");
  t.after(cleanup);
  await put("walkthrough/b.md", "---\nnext: a\n---\n\n# First\n");
  await put("walkthrough/a.md", "---\nnext: null\n---\n\n# Second\n");

  const model = await scanWorkspace(root);
  assert.equal(model.sequences.list.length, 1);
  assert.deepEqual(
    model.sequences.list[0].items.map((i) => i.path),
    ["walkthrough/b.md", "walkthrough/a.md"],
  );
});
