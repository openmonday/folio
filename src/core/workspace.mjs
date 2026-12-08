/* Build the page model for a folder: a Markdown tree plus whatever views the
 * lens files can derive from its contents. A lens that finds nothing
 * contributes nothing, and a lens that throws is reported as a diagnostic, so
 * one odd file can never blank the page. */
import fs from "node:fs/promises";
import path from "node:path";
import { BRAND } from "../brand.mjs";
import { runLens } from "../engine/lens.mjs";
import { loadLenses } from "../engine/load.mjs";
import { markdownSource } from "../engine/pick.mjs";
import { findPins } from "../engine/pins.mjs";
import { basename, dirname } from "../engine/util.mjs";
import { findSequences } from "./sequence.mjs";
import { walk } from "./walk.mjs";

const SEVERITY = { error: 0, warn: 1 };

export async function scanWorkspace(inputRoot) {
  const root = await fs.realpath(inputRoot);
  const st = await fs.stat(root);
  if (!st.isDirectory()) throw new Error("root is not a folder");

  const { tree, md, json, warnings } = await walk(root);
  const byDir = new Map();
  for (const f of md) {
    const dir = dirname(f.path);
    if (!byDir.has(dir)) byDir.set(dir, []);
    byDir.get(dir).push(f);
  }
  const readText = (rel) => fs.readFile(path.join(root, rel), "utf8").catch(() => null);

  // Every Markdown file is parsed at most once per scan, whichever lens asks.
  const cache = new Map();
  const ws = { root, md, json, byDir, readText };
  ws.load = (rel) => {
    if (!cache.has(rel)) {
      cache.set(rel, readText(rel).then((text) => (text == null ? null : markdownSource(text, {
        path: rel, dir: dirname(rel), sibling: (name) => ws.loadIn(dirname(rel), name),
      }))));
    }
    return cache.get(rel);
  };
  ws.loadIn = (dir, name) => {
    const hit = (byDir.get(dir) || []).find((f) => basename(f.path).toLowerCase() === String(name).toLowerCase());
    return hit ? ws.load(hit.path) : null;
  };

  const { lenses, diagnostics: lensErrors } = await loadLenses(readText);
  const views = [];
  const docs = {};
  const diagnostics = [...warnings, ...lensErrors];
  for (const lens of lenses) {
    try {
      const out = await runLens(lens, ws);
      views.push(...out.views.map((v) => ({ ...v, id: `${v.lens}/${v.slug}` })));
      for (const { path: p, ...ref } of out.docs) (docs[p] ||= []).push(ref);
      diagnostics.push(...out.diagnostics);
    } catch (err) {
      diagnostics.push({ severity: "warn", path: ".", message: `${lens.label || lens.id} view skipped: ${err?.message || err}` });
    }
  }
  diagnostics.sort((a, b) => (SEVERITY[a.severity] ?? 2) - (SEVERITY[b.severity] ?? 2));

  const sequences = await findSequences(ws);

  return {
    ok: true,
    app: BRAND.name,
    root,
    name: path.basename(root) || root,
    tree,
    docCount: md.length,
    recent: [...md].sort((a, b) => b.mtime - a.mtime).slice(0, 8).map(({ path: p, mtime }) => ({ path: p, mtime })),
    pins: findPins(md),
    views,
    docs,
    sequences,
    diagnostics,
  };
}
