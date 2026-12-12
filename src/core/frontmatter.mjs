/* A deliberately small YAML subset for Markdown front matter: scalars, block
 * lists, inline `[a, b]` lists, and quoted strings. Anything else is ignored
 * rather than rejected, so a skill can add fields without breaking Unfold. */

const unquote = (v) => v.replace(/^(["'])(.*)\1$/, "$2");

function scalar(raw) {
  const v = raw.trim();
  if (v === "" || v === "~" || v === "null") return null;
  if (v.startsWith("[") && v.endsWith("]")) {
    return v.slice(1, -1).split(",").map((x) => unquote(x.trim())).filter(Boolean);
  }
  return unquote(v);
}

/** Returns `{ data, body, raw }`; `data` is `{}` when there is no front matter. */
export function parseFrontMatter(md) {
  const m = md.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!m) return { data: {}, body: md, raw: null };
  const data = {};
  let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const item = line.match(/^\s+-\s+(.*)$/);
    if (item && key) {
      if (!Array.isArray(data[key])) data[key] = [];
      data[key].push(unquote(item[1].trim()));
      continue;
    }
    const kv = line.match(/^([A-Za-z_][\w-]*):(?:\s+(.*))?$/);
    if (kv) {
      key = kv[1];
      data[key] = kv[2] == null ? [] : scalar(kv[2]);
    }
  }
  for (const k of Object.keys(data)) {
    if (Array.isArray(data[k]) && !data[k].length) data[k] = null;
  }
  return { data, body: md.slice(m[0].length), raw: m[1] };
}

/** Coerce a front-matter value to a list of strings. */
export function asList(value) {
  if (value == null) return [];
  return (Array.isArray(value) ? value : [value]).map(String).filter(Boolean);
}
