import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { resolveTarget } from "../src/cli/target.mjs";

async function makeRoot(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "unfold-target-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test("a folder is served as-is, with no route and no view chosen by its name", async (t) => {
  const root = await makeRoot(t);
  for (const dir of [".context", ".lessons", "issues", "notes"]) await mkdir(path.join(root, dir));

  for (const dir of [".context", ".lessons", "issues", "notes"]) {
    assert.deepEqual(await resolveTarget(dir, root), { root: path.join(root, dir), route: null, file: false });
  }
  assert.deepEqual(await resolveTarget(undefined, root), { root, route: null, file: false });
  assert.deepEqual(await resolveTarget(".", path.join(root, "notes")), {
    root: path.join(root, "notes"), route: null, file: false,
  });
});

test("a Markdown file is served from its parent folder and opened in the browser", async (t) => {
  const root = await makeRoot(t);
  for (const [dir, name, encoded] of [
    ["issues/demo", "spec.md", "spec.md"],
    ["notes", "a # b.markdown", "a%20%23%20b.markdown"],
  ]) {
    await mkdir(path.join(root, dir), { recursive: true });
    await writeFile(path.join(root, dir, name), "# Just Markdown");
    assert.deepEqual(await resolveTarget(path.join(dir, name), root), {
      root: path.join(root, dir), route: `#/doc/${encoded}`, file: true,
    });
  }
});

test("symlinks are followed by the name the user opens", async (t) => {
  const root = await makeRoot(t);
  await mkdir(path.join(root, "real"));
  await symlink(path.join(root, "real"), path.join(root, "alias"), "dir");
  assert.deepEqual(await resolveTarget("alias", root), { root: path.join(root, "alias"), route: null, file: false });
});

test("missing paths and non-Markdown files produce readable errors", async (t) => {
  const root = await makeRoot(t);
  await writeFile(path.join(root, "README.txt"), "");
  await writeFile(path.join(root, "data.json"), "{}");
  await assert.rejects(resolveTarget("README.txt", root), /not a Markdown file/);
  await assert.rejects(resolveTarget("data.json", root), /not a Markdown file/);
  await assert.rejects(resolveTarget("missing.md", root), /no such file or folder/);
});
