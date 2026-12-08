/* The value vocabulary of a lens file. A "pick" says where one value comes
 * from, so a lens file can describe a layout without any code:
 *
 *   "h1"                         the first `# Heading`
 *   "lead"                       the first paragraph after the title and header lines
 *   "folder"                     the item's folder name
 *   "id"                         the item's id
 *   { "id": "parent" }           the folder part of a path-like id ("core/read" → "core")
 *   { "header": "Status" }       a `Key: value` line under the title
 *   { "front": "inputs" }        a front-matter field
 *   { "section": "Goal" }        the first paragraph of `## Goal`
 *     "take": "bullets"          …or its bullet items, or "checklist" ({done,total})
 *   { "key": ["slug", "id"] }    a field of a JSON item (first one present)
 *   { "root": "title" }          a field of the JSON file itself
 *   { "text": "literal" }        a fixed value
 *   [a, b, c]                    the first of these that is not empty
 *
 * Modifiers on any object pick:
 *   "in": "rules.md"             read from a sibling file instead
 *   "as": "list" | "date" | "number" | "title"
 *   "none": ["None", "-"]        values that mean "nothing" */
import { parseFrontMatter } from "../core/frontmatter.mjs";
import { bullets, firstH1, firstParagraph, headerFields, sectionLines, titleCase } from "../core/markdown.mjs";
import { basename, dirname } from "./util.mjs";

const SHORT = {
  h1: { h1: true },
  lead: { lead: true },
  folder: { folder: "name" },
  id: { id: true },
};
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEADER_LINE = /^[A-Za-z][A-Za-z ]{0,30}:[ \t]*\S/;

export const isEmpty = (v) => v == null || v === "" || (Array.isArray(v) && !v.length);

/** Parse a Markdown text into the shape picks read from. */
export function markdownSource(text, { path, dir, id = null, sibling = null } = {}) {
  const { data, body } = parseFrontMatter(text);
  return { md: text, body, front: data, header: headerFields(text), path, dir, id, sibling };
}

function leadLines(body) {
  const lines = body.split(/\r?\n/);
  const h1 = lines.findIndex((l) => /^#\s/.test(l));
  const rest = h1 === -1 ? lines : lines.slice(h1 + 1);
  const out = [];
  let inHeader = true;
  for (const line of rest) {
    if (/^#{2,6}\s/.test(line) && out.some((l) => l.trim())) break;
    if (inHeader && (HEADER_LINE.test(line) || !line.trim())) continue;
    inHeader = false;
    out.push(line);
  }
  return out;
}

const firstKey = (obj, keys) => {
  if (!obj || typeof obj !== "object") return null;
  for (const k of [keys].flat()) if (obj[k] != null && obj[k] !== "") return obj[k];
  return null;
};

function read(spec, c) {
  if ("text" in spec) return spec.text;
  if (spec.id) return spec.id === "parent" ? dirname(c.id || "") || null : c.id;
  if (spec.folder) return spec.folder === "path" ? c.dir : basename(c.dir || "");
  if (spec.key) return firstKey(c.item, spec.key);
  if (spec.root) return firstKey(c.root, spec.root);
  if (c.md == null) return null;
  if (spec.h1) return firstH1(c.body);
  if (spec.lead) return firstParagraph(leadLines(c.body)) || null;
  if (spec.header) return c.header.fields.get(String(spec.header).toLowerCase()) ?? null;
  if (spec.front) return c.front[spec.front] ?? null;
  if (spec.section) {
    const lines = sectionLines(c.body, spec.section, spec.level || 2);
    if (!lines) return null;
    if (spec.take === "bullets") return bullets(lines);
    if (spec.take === "checklist") {
      const boxes = lines.filter((l) => /^\s*[-*]\s+\[[ xX]\]/.test(l));
      return boxes.length ? { done: boxes.filter((l) => /\[[xX]\]/.test(l)).length, total: boxes.length } : null;
    }
    return firstParagraph(lines) || null;
  }
  return null;
}

function toList(v) {
  if (v == null) return [];
  if (Array.isArray(v)) return v.filter((x) => x != null && x !== "").map((x) => String(x).trim());
  return String(v).split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
}

function shape(v, spec) {
  if (typeof v === "string") v = v.trim();
  const none = spec.none ? new Set(spec.none.map((s) => String(s).toLowerCase())) : null;
  const meaningful = (x) => !none || !none.has(String(x).trim().toLowerCase());
  if (spec.as === "list") return toList(v).filter(meaningful);
  if (Array.isArray(v)) return v.filter(meaningful);
  if (v != null && !meaningful(v)) return null;
  if (spec.as === "date") return typeof v === "string" && DATE.test(v) ? v : null;
  if (spec.as === "number") return Number.isFinite(Number(v)) && v !== "" && v != null ? Number(v) : null;
  if (spec.as === "title") return v ? titleCase(v) : null;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return v === "" ? null : v;
}

/** Resolve a pick against a source. Always async: `in` may read a sibling file. */
export async function pick(spec, src) {
  if (spec == null || src == null) return null;
  if (Array.isArray(spec)) {
    for (const s of spec) {
      const v = await pick(s, src);
      if (!isEmpty(v)) return v;
    }
    return null;
  }
  if (typeof spec === "string") spec = SHORT[spec] || { text: spec };
  let from = src;
  if (spec.in) {
    from = src.sibling ? await src.sibling(spec.in) : null;
    if (!from) return spec.as === "list" ? [] : null;
  }
  return shape(read(spec, from), spec);
}

/** Does a source meet a condition? `{ header: [...] }` or `{ front: [...] }`: any is present. */
export function meets(cond, src) {
  if (!cond) return true;
  if (!src || src.md == null) return false;
  const any = (keys, has) => [keys].flat().some(has);
  if (cond.header && !any(cond.header, (k) => src.header.fields.has(String(k).toLowerCase()))) return false;
  if (cond.front && !any(cond.front, (k) => Object.hasOwn(src.front, k))) return false;
  if (cond.section && !sectionLines(src.body, cond.section)) return false;
  return true;
}

/** Fill `{name}` placeholders in a diagnostic message. */
export const fill = (template, vars) => String(template).replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
