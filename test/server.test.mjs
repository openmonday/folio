import assert from "node:assert/strict";
import http from "node:http";
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { readAsset, readMarkdown } from "../src/core/read.mjs";
import { scanWorkspace } from "../src/core/workspace.mjs";
import { createRequestHandler } from "../src/server/http.mjs";
import { makeFolder } from "./helpers.mjs";

async function serve(t, root) {
  const publicDir = await mkdtemp(path.join(os.tmpdir(), "unfold-public-"));
  await writeFile(path.join(publicDir, "index.css"), "body{}");
  t.after(() => rm(publicDir, { recursive: true, force: true }));
  const handler = createRequestHandler({
    source: {
      scan: () => scanWorkspace(root),
      doc: (rel) => readMarkdown(root, rel),
      asset: (rel) => readAsset(root, rel),
    },
    publicDir,
    clients: new Set(),
  });
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => {
    server.closeAllConnections?.();
    server.close(resolve);
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

test("the model route returns the scanned workspace", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  const base = await serve(t, f.root);
  const res = await fetch(`${base}/api/model`);
  assert.equal(res.status, 200);
  const model = await res.json();
  assert.equal(model.ok, true);
  assert.equal(model.app, "unfold");
  assert.ok(model.views.some((v) => v.id === "issues/issues"));
});

test("document routes return Markdown and its front matter, and refuse non-documents", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put("notes/meta.md", "---\ntype: feat\n---\n\n# Meta\n");
  const base = await serve(t, f.root);

  const doc = await (await fetch(`${base}/api/doc?path=issues/demo/spec.md`)).json();
  assert.match(doc.md, /^# Demo/m);
  assert.equal(doc.path, "issues/demo/spec.md");

  const meta = await (await fetch(`${base}/api/doc?path=notes/meta.md`)).json();
  assert.equal(meta.meta.type, "feat");
  assert.match(meta.md, /^# Meta/m);

  const raw = await fetch(`${base}/api/raw?path=notes/today.md`);
  assert.equal(raw.headers.get("content-type"), "text/markdown; charset=utf-8");
  assert.equal(await raw.text(), "# Today\n");

  for (const rel of ["../etc/passwd", "/etc/passwd", "notes/missing.md", "map/one/rules.txt"]) {
    const res = await fetch(`${base}/api/doc?path=${encodeURIComponent(rel)}`);
    assert.equal(res.status, 404, `${rel} must not be readable`);
  }
});

test("documents that are symlinks out of the folder are refused", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  const outside = await mkdtemp(path.join(os.tmpdir(), "unfold-outside-"));
  t.after(() => rm(outside, { recursive: true, force: true }));
  await writeFile(path.join(outside, "secret.md"), "# secret\n");
  await symlink(path.join(outside, "secret.md"), path.join(f.root, "link.md"));
  const base = await serve(t, f.root);
  assert.equal((await fetch(`${base}/api/doc?path=link.md`)).status, 404);
});

test("assets load only from the allowlist, and writes are refused", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  await f.put("img/pic.png", "fake-png");
  await f.put("img/script.js", "alert(1)");
  const base = await serve(t, f.root);

  const png = await fetch(`${base}/api/asset?path=img/pic.png`);
  assert.equal(png.status, 200);
  assert.equal(png.headers.get("content-type"), "image/png");
  assert.equal(await png.text(), "fake-png");
  assert.equal((await fetch(`${base}/api/asset?path=img/script.js`)).status, 404);

  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const res = await fetch(`${base}/api/model`, { method });
    assert.equal(res.status, 405, `${method} must be read-only`);
  }
});

test("static files are served from the public folder with security headers", async (t) => {
  const f = await makeFolder();
  t.after(f.cleanup);
  const base = await serve(t, f.root);
  const res = await fetch(`${base}/index.css`);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "body{}");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.match(res.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal((await fetch(`${base}/../package.json`)).status, 404);
  assert.equal((await fetch(`${base}/%2e%2e/package.json`)).status, 404);
});
