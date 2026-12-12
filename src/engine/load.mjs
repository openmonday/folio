/* Lens files: the data that says what a layout looks like.
 *
 * The built-in lenses live in `lenses/*.json` at the top of this repository.
 * A served folder may add or replace lenses with a `.unfold.json` at its root:
 *
 *   { "lenses": [ { "id": "issues", ... } ], "disable": ["modules"] }
 *
 * A lens with the same id as a built-in replaces it. JSON only, so opening a
 * folder never runs code from it. */
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { BRAND } from "../brand.mjs";

const BUILTIN_DIR = fileURLToPath(new URL("../../lenses/", import.meta.url));
export const LOCAL_FILE = `.${BRAND.name}.json`;

let builtins = null;

/** Problems in a lens file, as plain sentences. Empty when it is usable. */
export function lensProblems(lens) {
  const out = [];
  if (!lens || typeof lens !== "object") return ["a lens must be an object"];
  if (typeof lens.id !== "string" || !/^[a-z][a-z0-9-]*$/.test(lens.id)) out.push("id must be lowercase letters, digits, or dashes");
  if (!["markdown", "json"].includes(lens.source)) out.push('source must be "markdown" or "json"');
  if (!lens.match || typeof lens.match !== "object") out.push("match is required");
  if (lens.view?.per && !["parent", "folder", "all"].includes(lens.view.per)) out.push('view.per must be "parent", "folder", or "all"');
  return out;
}

export async function builtinLenses() {
  if (builtins) return builtins;
  const names = (await fs.readdir(BUILTIN_DIR).catch(() => [])).filter((n) => n.endsWith(".json")).sort();
  const list = [];
  for (const name of names) {
    const lens = JSON.parse(await fs.readFile(path.join(BUILTIN_DIR, name), "utf8"));
    list.push(lens);
  }
  builtins = list;
  return list;
}

/** Built-in lenses merged with the served folder's `.unfold.json`. */
export async function loadLenses(readText) {
  const diagnostics = [];
  let lenses = [...(await builtinLenses())];
  let file = LOCAL_FILE;
  let raw = await readText(file);
  if (raw == null) {
    file = ".folio.json";
    raw = await readText(file);
  }
  if (raw != null) {
    let local = null;
    try { local = JSON.parse(raw); } catch (err) {
      diagnostics.push({ severity: "error", path: file, message: `not valid JSON: ${err.message}` });
    }
    if (local) {
      const off = new Set([local.disable || []].flat());
      lenses = lenses.filter((l) => !off.has(l.id));
      for (const lens of [local.lenses || []].flat()) {
        const problems = lensProblems(lens);
        if (problems.length) {
          diagnostics.push({ severity: "error", path: file, message: `lens ${lens?.id ?? "?"}: ${problems.join("; ")}` });
          continue;
        }
        lenses = [...lenses.filter((l) => l.id !== lens.id), lens];
      }
    }
  }
  lenses.sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
  return { lenses, diagnostics };
}
