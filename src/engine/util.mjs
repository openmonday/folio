/* Small helpers shared by lenses. */
import path from "node:path";

export const dirname = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
export const basename = (p) => p.slice(p.lastIndexOf("/") + 1);
export const stem = (p) => basename(p).replace(/\.[^.]+$/, "");

/** A URL-safe slug for a folder path: ".ir/issues" -> "ir-issues". */
export function pathSlug(p) {
  return p.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "root";
}

/**
 * Give each item a slug that is unique within its lens: the short preferred
 * name when it is unambiguous, otherwise the full path slug.
 */
export function assignSlugs(items, preferred, full) {
  const seen = new Map();
  for (const item of items) {
    const key = pathSlug(preferred(item));
    seen.set(key, (seen.get(key) || 0) + 1);
  }
  const used = new Set();
  for (const item of items) {
    let slug = pathSlug(preferred(item));
    if (seen.get(slug) > 1 || used.has(slug)) slug = pathSlug(full(item));
    for (let n = 2; used.has(slug); n += 1) slug = `${pathSlug(full(item))}-${n}`;
    used.add(slug);
    item.slug = slug;
  }
}

/** Display text for a folder path, home-relative paths excluded. */
export const folderLabel = (p) => (p === "" ? path.basename(process.cwd()) : p);

export function groupBy(items, key) {
  const map = new Map();
  for (const item of items) {
    const k = key(item);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(item);
  }
  return map;
}
