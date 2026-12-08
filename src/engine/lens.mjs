/* Run one lens file over the walked workspace.
 *
 * A lens file (see lenses/*.json) is pure data: which files are items, how
 * items group into views, and where each field comes from. This engine turns
 * it into views of nodes with dependencies, checks them, and reports
 * diagnostics. Nothing here knows about issues, modules, or plans; change the
 * lens file when a layout changes. */
import { titleCase } from "../core/markdown.mjs";
import { findCycles, normalizeStatus, resolveStates, summarize } from "./graph.mjs";
import { fill, isEmpty, meets, pick } from "./pick.mjs";
import { assignSlugs, basename, dirname, groupBy, stem } from "./util.mjs";

const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }).compare;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const asDate = (v) => (typeof v === "string" && DATE.test(v.trim()) ? v.trim() : null);
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

function fileTest(pattern) {
  const re = new RegExp(`^${String(pattern).split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`, "i");
  return (p) => re.test(basename(p));
}

function commonPrefix(dirs) {
  const parts = dirs.map((d) => d.split("/"));
  const first = parts[0] || [];
  let n = 0;
  while (n < first.length && parts.every((p) => p[n] === first[n])) n += 1;
  const shortest = Math.min(...parts.map((p) => p.length));
  return first.slice(0, Math.min(n, shortest - 1)).join("/");
}

/** Path references match by suffix in either direction: `.ir/mods/a` finds `mods/a`, and `a` finds `mods/a`. */
function pathResolver(nodes) {
  const clean = (ref) => String(ref).trim().replace(/^\.?\//, "").replace(/\/+$/, "").replace(/\.md$/i, "").replace(/\/[^/]*interface$/i, "");
  return (ref) => {
    const want = clean(ref);
    const exact = nodes.find((n) => n._dir === want);
    if (exact) return exact.id;
    const hits = nodes.filter((n) => want.endsWith(`/${n._dir}`) || n._dir.endsWith(`/${want}`));
    hits.sort((a, b) => b._dir.length - a._dir.length);
    return hits[0]?.id ?? null;
  };
}

/** Stem references match sibling filenames with or without `.md` extension, case-insensitively. */
function stemResolver(nodes) {
  const byStem = new Map(nodes.map((n) => [n.id.toLowerCase(), n.id]));
  return (ref) => {
    const want = String(ref).trim().replace(/^\.\//, "").replace(/\.(md|markdown)$/i, "").toLowerCase();
    return byStem.get(want) ?? null;
  };
}

/** Order nodes by following dependency chains from roots, breaking ties naturally. */
function chainOrder(nodes) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const nextOf = new Map(nodes.map((n) => [n.id, []]));
  const indeg = new Map(nodes.map((n) => [n.id, 0]));
  for (const n of nodes) {
    for (const dep of n.deps) {
      if (!byId.has(dep)) continue;
      nextOf.get(dep).push(n.id);
      indeg.set(n.id, indeg.get(n.id) + 1);
    }
  }
  for (const list of nextOf.values()) list.sort(natural);

  const ordered = [];
  const seen = new Set();
  const walkChain = (startId) => {
    const queue = [startId];
    while (queue.length) {
      const id = queue.shift();
      if (seen.has(id)) continue;
      seen.add(id);
      ordered.push(byId.get(id));
      for (const nxt of nextOf.get(id)) {
        if (!seen.has(nxt)) queue.push(nxt);
      }
    }
  };

  const roots = nodes.filter((n) => indeg.get(n.id) === 0).sort((a, b) => natural(a.id, b.id));
  for (const r of roots) walkChain(r.id);
  const rest = nodes.filter((n) => !seen.has(n.id)).sort((a, b) => natural(a.id, b.id));
  for (const n of rest) walkChain(n.id);
  return ordered;
}

/* ---------- finding items ---------- */

async function markdownItems(lens, ws) {
  const m = lens.match || {};
  const test = fileTest(m.file || "*.md");
  const out = [];
  for (const f of ws.md) {
    if (!test(f.path)) continue;
    const src = await ws.load(f.path);
    if (!src || !meets(m.when, src)) continue;
    if (m.unless) {
      const other = await src.sibling(m.unless.file);
      if (other && meets(m.unless.when, other)) continue;
    }
    out.push({ kind: "md", src, dir: src.dir, path: f.path, at: f.path });
  }
  return out;
}

async function jsonPlans(lens, ws) {
  const m = lens.match || {};
  const test = fileTest(m.file || "*.json");
  const keys = [m.list || "items"].flat();
  const has = [m.itemHas || "id"].flat();
  const hint = new RegExp(`"(${keys.map((k) => k.replace(/\W/g, "")).join("|")})"`);
  const out = [];
  for (const f of ws.json) {
    if (!test(f.path)) continue;
    const raw = await ws.readText(f.path);
    if (raw == null || !hint.test(raw)) continue;
    let data;
    try { data = JSON.parse(raw); } catch { continue; }
    if (!data || typeof data !== "object" || Array.isArray(data)) continue;
    const key = keys.find((k) => Array.isArray(data[k]) && data[k].length
      && data[k].every((u) => u && typeof u === "object" && has.some((h) => typeof u[h] === "string" && u[h].trim())));
    if (key) out.push({ file: f, data, key, dir: dirname(f.path) });
  }
  return out;
}

/* ---------- building nodes ---------- */

function noteFinder(ws) {
  const index = new Map();
  for (const f of ws.md) {
    const key = basename(f.path).toLowerCase();
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(f.path);
  }
  return (name, { group, folder }) => {
    const candidates = index.get(name.toLowerCase()) || [];
    if (candidates.length <= 1) return candidates[0] ?? null;
    const score = (p) => (group && p.includes(`/${group}/`) ? 2 : 0)
      + (folder && (p.startsWith(`${folder}/`) || p.includes(`/${folder}/`)) ? 1 : 0);
    const ranked = candidates.map((p) => [score(p), p]).sort((a, b) => b[0] - a[0] || a[1].localeCompare(b[1]));
    return ranked[0][0] > 0 ? ranked[0][1] : null;
  };
}

async function buildNode(lens, item, ctx) {
  const N = lens.node || {};
  const { src } = item;
  const say = (check, vars = {}) => ctx.report(check, item.at, { id: src.id, ...vars });

  const title = (await pick(N.title, src)) || titleCase(src.id);

  let status;
  let statusRaw = null;
  const S = N.status || {};
  if (S.if) {
    status = isEmpty(await pick(S.if, src)) ? (S.else || "ok") : (S.then || "flagged");
  } else {
    statusRaw = await pick(S.from, src);
    const raw = statusRaw ?? S.default ?? null;
    const mapped = raw != null && S.map?.[String(raw).toLowerCase()];
    status = raw == null ? "unknown" : (mapped || normalizeStatus(raw));
    const dupe = S.from?.header && src.header?.dupes.has(String(S.from.header).toLowerCase());
    if (status === "unknown" || dupe || (S.allowed && !S.allowed.includes(status))) {
      status = "unknown";
      say(S.invalid, { raw: statusRaw ?? "" });
    }
  }

  const refs = { deps: [], dependents: [] };
  if (N.deps) {
    const D = N.deps;
    const list = [...new Set([await pick(D.from, src)].flat().filter(Boolean).map(String))];
    const header = D.from?.header ? String(D.from.header).toLowerCase() : null;
    const missing = D.required && header && !src.header?.fields.has(header);
    const dupe = header && src.header?.dupes.has(header);
    const pattern = D.pattern ? new RegExp(D.pattern) : null;
    if (missing || dupe || (pattern && !list.every((s) => pattern.test(s)))) say(D.invalid);
    else refs.deps = list;
  }
  if (N.dependents) refs.dependents = [...new Set([await pick(N.dependents.from, src)].flat().filter(Boolean).map(String))];

  const meta = [];
  for (const m of N.meta || []) {
    const v = await pick(m.from, src);
    if (isEmpty(v)) continue;
    const entry = { label: m.label };
    if (Array.isArray(v)) entry.values = v; else entry.value = String(v);
    if (m.code) entry.code = true;
    meta.push(entry);
  }

  const badges = [];
  for (const b of N.badges || []) {
    if (b.checklist) {
      const c = await pick({ section: b.checklist, take: "checklist", in: b.in }, src);
      if (c) badges.push({ text: `${c.done}/${c.total} ${b.label || "checks"}`, tone: c.done === c.total ? "good" : "neutral" });
      continue;
    }
    const v = await pick(b.count, src);
    const n = Array.isArray(v) ? v.length : Number(v) || 0;
    if (n) badges.push({ text: `${n} ${n === 1 ? b.one : b.many || `${b.one}s`}`, tone: b.tone || "neutral" });
  }

  const node = {
    id: src.id,
    title,
    status,
    statusRaw,
    deps: [],
    summary: (await pick(N.summary, src)) || "",
    group: (await pick(N.group, src)) || null,
    day: asDate(await pick(N.day, src)),
    tag: (await pick(N.tag, src)) || null,
    meta,
    badges,
    docs: [],
    _refs: refs,
    _dir: item.relDir ?? item.dir,
    _at: item.at,
  };
  node.lists = [];
  for (const l of N.lists || []) {
    const items = [await pick(l.from, src)].flat().filter(Boolean).map(String);
    if (items.length) node.lists.push({ label: l.label, items, tone: l.tone || "neutral" });
  }

  const Dc = N.docs || {};
  if (item.kind === "md" && Dc.self !== false) {
    const label = Dc.self || titleCase(stem(item.path));
    node.docs.push({ role: label.toLowerCase(), label, path: item.path });
  }
  if (item.kind === "md" && Dc.siblings) {
    const others = (ctx.ws.byDir.get(item.dir) || []).filter((f) => f.path !== item.path).sort((a, b) => a.path.localeCompare(b.path));
    if (Dc.siblings === true) {
      for (const f of others) node.docs.push({ role: stem(f.path).toLowerCase(), label: titleCase(stem(f.path)), path: f.path });
    } else {
      for (const want of Dc.siblings) {
        const f = others.find((o) => basename(o.path).toLowerCase() === want.file.toLowerCase());
        if (f) node.docs.push({ role: want.label.toLowerCase(), label: want.label, path: f.path });
      }
    }
  }
  if (Dc.note) {
    const label = Dc.noteLabel || "Note";
    const found = ctx.findNote(fill(Dc.note, { id: node.id }), { group: node.group, folder: basename(item.dir) });
    if (found) node.docs.push({ role: label.toLowerCase(), label, path: found });
    else if (Dc.missing && [Dc.missing.when || []].flat().includes(status)) say(Dc.missing);
  }

  for (const r of N.require || []) if (isEmpty(await pick(r.from, src))) say(r);
  return node;
}

/* ---------- views ---------- */

function presentationsOf(lens, nodes) {
  return (lens.view?.presentations || ["graph", "list"]).flatMap((p) => {
    if (typeof p === "string") return [p];
    return nodes.some((n) => !isEmpty(n[p.ifAny])) ? [p.name] : [];
  });
}

async function blocksOf(lens, viewSrc) {
  const out = [];
  for (const spec of lens.view?.blocks || []) {
    const block = { type: spec.type };
    for (const [k, v] of Object.entries(spec)) {
      if (k === "type") continue;
      block[k] = ["label", "tone", "icon"].includes(k) ? v : await pick(v, viewSrc);
    }
    if (!isEmpty(block.value)) out.push(block);
  }
  return out;
}

async function dueOf(spec, viewSrc, nodes, ws) {
  if (!spec?.file) return null;
  const path = viewSrc.dir ? `${viewSrc.dir}/${spec.file}` : spec.file;
  if (!ws.json.some((f) => f.path === path)) return null;
  let data;
  try { data = JSON.parse((await ws.readText(path)) || ""); } catch { return null; }
  const nodeKey = spec.node || "node";
  const dateKey = spec.date || "due";
  const levelKey = spec.level || "level";
  const saved = new Map((Array.isArray(data?.[spec.list || "items"]) ? data[spec.list || "items"] : [])
    .filter((i) => i?.[nodeKey]).map((i) => [String(i[nodeKey]), i]));
  const items = [];
  const after = spec.after;
  for (const node of nodes) {
    if (!after || node.state !== after.state || (after.except && Object.entries(after.except).some(([k, v]) => node[k] === v))) continue;
    const item = saved.get(node.id);
    saved.delete(node.id);
    const base = node[after.from || "day"];
    const due = item?.[dateKey] ?? (base && DATE.test(base) ? addDays(base, after.days ?? 1) : null);
    if (due) items.push({ node: node.id, level: Number(item?.[levelKey]) || 1, due });
  }
  for (const [id, item] of saved) {
    if (DATE.test(item[dateKey] || "") && nodes.some((n) => n.id === id)) items.push({ node: id, level: Number(item[levelKey]) || 1, due: item[dateKey] });
  }
  return items;
}

async function finishView(lens, group, ctx) {
  const { ws } = ctx;
  const seen = new Set();
  const nodes = [];
  for (const item of group.items) {
    if (seen.has(item.src.id)) {
      ctx.report(lens.checks?.duplicate || { severity: "error", message: "{id}: duplicate id" }, item.at, { id: item.src.id });
      continue;
    }
    seen.add(item.src.id);
    nodes.push(await buildNode(lens, item, ctx));
  }

  const ids = new Set(nodes.map((n) => n.id));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const match = lens.node?.deps?.match || "id";
  const resolve = match === "path" ? pathResolver(nodes)
    : match === "stem" ? stemResolver(nodes)
    : (ref) => (ids.has(ref) ? ref : null);
  const vars = { view: group.path || "this folder" };
  for (const node of nodes) {
    for (const ref of node._refs.deps) {
      const id = resolve(ref);
      if (id == null) {
        ctx.report(lens.node.deps.missing, node._at, { ...vars, id: node.id, ref });
        if (match === "id") node.deps.push(ref);
      } else if (id === node.id) {
        ctx.report(lens.checks?.self, node._at, { ...vars, id: node.id, ref });
      } else node.deps.push(id);
    }
    for (const ref of node._refs.dependents) {
      const id = resolve(ref);
      if (id == null) ctx.report(lens.node.dependents.missing, node._at, { ...vars, id: node.id, ref });
      else if (id !== node.id) byId.get(id).deps.push(node.id);
    }
  }
  for (const node of nodes) node.deps = [...new Set(node.deps)];
  const satisfied = new Set(lens.states?.satisfiedBy || ["done"]);
  resolveStates(nodes, (n) => satisfied.has(n.status));
  if (lens.view?.sort === "id") nodes.sort((a, b) => natural(a.id, b.id));
  else if (lens.view?.sort === "chain") {
    const ordered = chainOrder(nodes);
    nodes.splice(0, nodes.length, ...ordered);
  }

  for (const cycle of findCycles(nodes)) {
    ctx.report(lens.checks?.cycle || { severity: "error", message: "dependency cycle: {cycle}" },
      byId.get(cycle[0])._at, { cycle: cycle.join(" → ") });
  }

  const viewSrc = group.src;
  const range = lens.view?.range ? {
    start: asDate(await pick(lens.view.range.start, viewSrc)),
    end: asDate(await pick(lens.view.range.end, viewSrc)),
  } : null;
  const view = {
    lens: lens.id,
    lensLabel: lens.label,
    icon: lens.icon || "layers",
    slug: group.slug,
    title: (await pick(lens.view?.title, viewSrc)) || titleCase(basename(group.path) || lens.id),
    path: group.path,
    noun: lens.noun || ["item", "items"],
    presentations: presentationsOf(lens, nodes),
    article: Array.isArray(lens.view?.article) ? lens.view.article : [],
    blocks: await blocksOf(lens, viewSrc),
    range: range && (range.start || range.end) ? range : null,
    due: await dueOf(lens.view?.due, viewSrc, nodes, ws),
    nodes: nodes.map(({ _refs, _dir, _at, ...n }) => n),
    summary: summarize(nodes),
  };
  const docs = view.nodes.flatMap((n) => n.docs.map((d) => ({ ...d, view: `${lens.id}/${group.slug}`, node: n.id })));
  return { view, docs };
}

/** Run a lens file; returns `{ views, docs, diagnostics }`. */
export async function runLens(lens, ws) {
  const diagnostics = [];
  const ctx = {
    ws,
    findNote: noteFinder(ws),
    report(check, path, vars) {
      if (!check) return;
      diagnostics.push({ severity: check.severity || "warn", path, message: fill(check.message || "problem", vars) });
    },
  };

  const groups = [];
  const per = lens.view?.per || "all";
  if (lens.source === "json") {
    for (const plan of await jsonPlans(lens, ws)) {
      const sibling = (name) => ws.loadIn(plan.dir, name);
      const viewSrc = { root: plan.data, dir: plan.dir, path: plan.file.path, sibling };
      const items = plan.data[plan.key].map((u) => {
        const src = { item: u, root: plan.data, dir: plan.dir, path: plan.file.path, sibling };
        return { kind: "json", src, dir: plan.dir, path: plan.file.path, at: plan.file.path };
      });
      for (const item of items) item.src.id = String(await pick(lens.node?.id || { key: "id" }, item.src) || "").trim();
      groups.push({ path: plan.file.path, dir: plan.dir, items: items.filter((i) => i.src.id), src: viewSrc, slugBase: basename(plan.dir) || stem(plan.file.path) });
    }
  } else {
    const items = await markdownItems(lens, ws);
    const key = (it) => (per === "parent" ? dirname(it.dir) : per === "folder" ? it.dir : "");
    for (const [k, list] of groupBy(items, key)) {
      const path = per === "all" ? commonPrefix(list.map((i) => i.dir)) : k;
      const idMode = lens.node?.id || "folder";
      for (const it of list) {
        it.relDir = path ? it.dir.slice(path.length + 1) : it.dir;
        it.src.id = idMode === "stem" ? stem(it.path)
          : idMode === "path" ? (it.relDir || basename(it.dir))
          : basename(it.dir) || stem(it.path);
      }
      const src = { dir: path, path, sibling: (name) => ws.loadIn(path, name) };
      groups.push({ path, dir: path, items: list, src, slugBase: basename(path) || lens.id });
    }
  }

  const fixedSlug = typeof lens.view?.slug === "string" ? lens.view.slug : null;
  assignSlugs(groups, (g) => fixedSlug || g.slugBase, (g) => g.path || lens.id);

  const minItems = lens.view?.minItems ?? 1;
  const views = [];
  const docs = [];
  for (const group of groups) {
    if (group.items.length < minItems) continue;
    const out = await finishView(lens, group, ctx);
    views.push(out.view);
    docs.push(...out.docs);
  }
  return { views, docs, diagnostics };
}
