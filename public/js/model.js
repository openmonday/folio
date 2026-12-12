/* Read-only lookups over the page model the server sends. No DOM, no routing. */
import { S } from "./state.js";
import { baseName, dirName } from "./util.js";

export const STATE_LABEL = {
  done: "Done", active: "In progress", ready: "Ready", waiting: "Waiting",
  skipped: "Skipped", dropped: "Dropped", unknown: "Unknown", ok: "Healthy", breach: "Breach",
};

export const model = () => S.model;
export const views = () => S.model?.views || [];
export const viewById = (id) => views().find((v) => v.id === id) || null;
export const viewFor = (lens, slug) => views().find((v) => v.lens === lens && v.slug === slug) || null;
export const viewsOfLens = (lens) => views().filter((v) => v.lens === lens);

/** One entry per lens, in display order. */
export function lensGroups() {
  const out = [];
  for (const view of views()) {
    let group = out.find((g) => g.lens === view.lens);
    if (!group) out.push(group = { lens: view.lens, label: view.lensLabel, views: [] });
    group.views.push(view);
  }
  return out;
}

export const nodeOf = (view, id) => view?.nodes.find((n) => n.id === id) || null;
export const dependentsOf = (view, id) => view.nodes.filter((n) => n.deps.includes(id));
export const nodeKey = (view, node) => `${view.id}#${node.id}`;

/** Every lens reference to a document (a doc can belong to several views). */
export function contextsFor(path) {
  return (S.model?.docs?.[path] || []).flatMap((ref) => {
    const view = viewById(ref.view);
    const node = view && nodeOf(view, ref.node);
    return node ? [{ ...ref, view, node }] : [];
  });
}

export function flatDocs(nodes = S.model?.tree || [], out = []) {
  for (const n of nodes) {
    if (n.type === "file") out.push(n);
    else flatDocs(n.children, out);
  }
  return out;
}

export const hasDoc = (path) => flatDocs().some((d) => d.path === path);

/** Follow the visible document tabs when present, otherwise the file rail. */
export function siblingsOf(path, node) {
  const files = node?.docs.length > 1 ? node.docs : flatDocs().filter((d) => dirName(d.path) === dirName(path));
  const i = files.findIndex((d) => d.path === path);
  if (i === -1) return { prev: null, next: null };
  return { prev: files[i - 1] || null, next: files[i + 1] || null };
}

export const pctDone = (summary) => (summary.total ? Math.round((summary.done / summary.total) * 100) : 0);

/** Nodes worth doing next across every graph view. */
export function readyNodes() {
  return views().flatMap((view) => view.nodes.filter((n) => n.state === "ready").map((node) => ({ view, node })));
}

export function title(doc) {
  return baseName(doc.path).replace(/\.(md|markdown)$/i, "");
}
