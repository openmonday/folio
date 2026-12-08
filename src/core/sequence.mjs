/* Detect ordered document sequences from Markdown front matter (`prev` / `next`
 * pointers between sibling files in the same folder). Structure is inferred
 * from the files themselves, matching Folio's built-in lenses. */
import { firstH1, titleCase } from "./markdown.mjs";
import { basename } from "../engine/util.mjs";

const EMPTY_REF = /^(none|null|n\/a|-|—)?$/i;

function normalizeRef(raw) {
  if (raw == null || raw === false) return null;
  const s = String(raw).trim();
  if (!s || EMPTY_REF.test(s)) return null;
  return s.replace(/^\.\//, "");
}

function stem(p) {
  return basename(p).replace(/\.(md|markdown)$/i, "");
}

function shortTitle(title) {
  const idx = title.search(/[:\uff1a]/);
  return idx > 0 ? title.slice(0, idx).trim() : title;
}

function resolveSibling(ref, byName) {
  if (!ref) return null;
  const low = ref.toLowerCase();
  return byName.get(low) || byName.get(`${low}.md`) || byName.get(`${low}.markdown`) || null;
}

/**
 * Scan every folder in the workspace for Markdown files declaring `prev` or
 * `next` in front matter and assemble them into ordered document sequences.
 */
export async function findSequences(ws) {
  const list = [];
  const byPath = {};

  for (const [dir, files] of ws.byDir.entries()) {
    const nodes = new Map();
    const byName = new Map();

    for (const f of files) {
      const src = await ws.load(f.path);
      const fm = src?.front;
      if (!fm || (!("prev" in fm) && !("next" in fm))) continue;
      const title = firstH1(src.body) || stem(f.path);
      const node = {
        path: f.path,
        title,
        short: shortTitle(title),
        prevRaw: normalizeRef(fm.prev),
        nextRaw: normalizeRef(fm.next),
        prev: null,
        next: null,
      };
      nodes.set(f.path, node);
      const name = basename(f.path).toLowerCase();
      byName.set(name, f.path);
      byName.set(stem(f.path).toLowerCase(), f.path);
    }

    if (!nodes.size) continue;

    // Resolve links and fill symmetric edges when one side omits a pointer.
    for (const node of nodes.values()) {
      node.prev = resolveSibling(node.prevRaw, byName);
      node.next = resolveSibling(node.nextRaw, byName);
    }
    for (const node of nodes.values()) {
      if (node.next && nodes.has(node.next) && !nodes.get(node.next).prev) {
        nodes.get(node.next).prev = node.path;
      }
      if (node.prev && nodes.has(node.prev) && !nodes.get(node.prev).next) {
        nodes.get(node.prev).next = node.path;
      }
    }

    const ordered = [...nodes.values()].sort((a, b) => a.path.localeCompare(b.path));
    const heads = ordered.filter((n) => !n.prev || !nodes.has(n.prev));
    const visited = new Set();
    const dirSeqs = [];

    const walkSeq = (start) => {
      const items = [];
      let cur = start;
      while (cur && !visited.has(cur.path)) {
        visited.add(cur.path);
        items.push({ path: cur.path, title: cur.title, short: cur.short });
        cur = cur.next ? nodes.get(cur.next) : null;
      }
      if (items.length) dirSeqs.push(items);
    };

    for (const h of heads) walkSeq(h);
    // Cover any isolated cycle so no linked file is silently dropped.
    for (const n of ordered) if (!visited.has(n.path)) walkSeq(n);

    const dirLabel = dir && dir !== "." ? titleCase(basename(dir)) : "Sequence";
    dirSeqs.forEach((items, idx) => {
      const id = dirSeqs.length === 1 ? (dir || ".") : `${dir || "."}#${idx + 1}`;
      list.push({ id, title: dirLabel, items });
      items.forEach((item, i) => {
        byPath[item.path] = { seqId: id, index: i };
      });
    });
  }

  return { list, byPath };
}
