/* Pinned documents: well-known project files worth surfacing on the Overview.
 * Matching is by file name only, so pins follow the files when folders move. */
import { basename } from "./util.mjs";

const PINS = [
  { match: /^(terms|glossary|context)\.md$/i, label: "Glossary", rank: 0 },
  { match: /^readme\.md$/i, label: "README", rank: 1 },
  { match: /^(agents|claude)\.md$/i, label: "Agent guide", rank: 2 },
  { match: /^learner\.md$/i, label: "Learner profile", rank: 3 },
];
const MAX_DEPTH = 3;

export function findPins(md) {
  const best = new Map();
  for (const file of md) {
    const depth = file.path.split("/").length - 1;
    if (depth > MAX_DEPTH) continue;
    const pin = PINS.find((p) => p.match.test(basename(file.path)));
    if (!pin) continue;
    const key = `${pin.label}:${file.path.split("/").slice(0, -1).join("/")}`;
    const prev = best.get(pin.label)?.[0];
    if (!prev || depth < prev.depth) best.set(pin.label, [{ path: file.path, label: pin.label, rank: pin.rank, depth, key }]);
    else if (depth === prev.depth) best.get(pin.label).push({ path: file.path, label: pin.label, rank: pin.rank, depth, key });
  }
  return [...best.values()].flat().sort((a, b) => a.rank - b.rank || a.path.localeCompare(b.path))
    .map(({ path, label }, _i, all) => {
      const twins = all.filter((p) => p.label === label).length > 1;
      const dir = path.split("/").slice(-2, -1)[0];
      return { path, label: twins && dir ? `${label} · ${dir}` : label };
    });
}
