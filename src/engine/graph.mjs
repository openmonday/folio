/* Dependency analysis shared by every lens that produces a graph.
 *
 * A lens supplies nodes with a normalized `status` and a list of dependency
 * ids; this module derives each node's presentation `state` and finds cycles.
 * The vocabulary is fixed here, so the client never needs to know where a
 * node came from:
 *
 *   done · active · ready · waiting · skipped · dropped · unknown
 */

export const STATUS_ALIASES = new Map([
  ["pending", "pending"], ["planned", "pending"], ["todo", "pending"], ["open", "pending"], ["backlog", "pending"],
  ["in-progress", "active"], ["in progress", "active"], ["active", "active"], ["doing", "active"], ["wip", "active"],
  ["done", "done"], ["complete", "done"], ["completed", "done"], ["closed", "done"], ["finished", "done"],
  ["skipped", "skipped"], ["skip", "skipped"],
  ["dropped", "dropped"], ["abandoned", "dropped"], ["cancelled", "dropped"], ["canceled", "dropped"], ["wontfix", "dropped"],
]);

export function normalizeStatus(raw) {
  const key = String(raw ?? "").trim().toLowerCase();
  return STATUS_ALIASES.get(key) ?? "unknown";
}

/**
 * Fill `state` on every node. `satisfies(node)` says whether a finished node
 * unblocks its dependents (issues: done; plans: done or skipped). A dependency
 * that does not exist never counts as satisfied.
 */
export function resolveStates(nodes, satisfies = (n) => n.status === "done") {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const node of nodes) {
    const open = node.deps.filter((id) => !(byId.has(id) && satisfies(byId.get(id))));
    node.open = open;
    node.state = node.status === "pending" ? (open.length ? "waiting" : "ready") : node.status;
  }
  return nodes;
}

/** Dependency cycles as id trails, each reported once. */
export function findCycles(nodes) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const cycles = [];
  const done = new Set();
  const stack = [];
  const onStack = new Set();
  function visit(node) {
    if (done.has(node.id)) return;
    stack.push(node.id);
    onStack.add(node.id);
    for (const id of node.deps) {
      const next = byId.get(id);
      if (!next) continue;
      if (onStack.has(id)) cycles.push([...stack.slice(stack.indexOf(id)), id]);
      else visit(next);
    }
    stack.pop();
    onStack.delete(node.id);
    done.add(node.id);
  }
  nodes.forEach(visit);
  return cycles;
}

export function summarize(nodes) {
  const counts = {};
  for (const n of nodes) counts[n.state] = (counts[n.state] || 0) + 1;
  return { total: nodes.length, counts, done: counts.done || 0, skipped: counts.skipped || 0 };
}
