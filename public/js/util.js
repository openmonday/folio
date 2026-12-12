/* Formatting and date helpers. Dates are plain `YYYY-MM-DD` strings in local time. */

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const pad = (n) => String(n).padStart(2, "0");
export const isoDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => isoDate();

const utc = (s) => Date.parse(`${s}T00:00:00Z`);
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / 86400000);
export const addDays = (s, n) => new Date(utc(s) + n * 86400000).toISOString().slice(0, 10);

export function fmtDay(s, opts = { month: "short", day: "numeric" }) {
  return new Date(utc(s)).toLocaleDateString(undefined, { ...opts, timeZone: "UTC" });
}
export const weekday = (s) => new Date(utc(s)).toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" });

/** "in 3 days", "today", "2 days ago" */
export function relDay(s, now = today()) {
  const d = daysBetween(now, s);
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d === -1) return "yesterday";
  return d > 0 ? `in ${d} days` : `${-d} days ago`;
}

export function relTime(ms, now = Date.now()) {
  const s = Math.round((now - ms) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 14) return `${d} d ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export const baseName = (p) => p.slice(p.lastIndexOf("/") + 1);
export const dirName = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
export const stemOf = (p) => baseName(p).replace(/\.[^.]+$/, "");

export const encodePath = (p) => String(p || "").split("/").map(encodeURIComponent).join("/");
export function decodePath(p) {
  return String(p || "").split("/").map((s) => { try { return decodeURIComponent(s); } catch { return s; } }).join("/");
}

/** Resolve `rel` against the folder of `base`; null when it escapes the root. */
export function resolvePath(base, rel) {
  const parts = base ? base.split("/").slice(0, -1).filter(Boolean) : [];
  for (const raw of String(rel).split("/")) {
    let part = raw;
    try { part = decodeURIComponent(raw); } catch { /* keep raw */ }
    if (!part || part === ".") continue;
    if (part === "..") { if (!parts.length) return null; parts.pop(); } else parts.push(part);
  }
  return parts.join("/");
}

export const debounce = (fn, ms) => {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
};

export function storage(key, fallback = null) {
  try {
    // Keep existing preferences and review notes until saved under the new name.
    return localStorage.getItem(key) ?? localStorage.getItem(key.replace(/^unfold\./, "folio.")) ?? fallback;
  } catch { return fallback; }
}
export function store(key, value) {
  try { localStorage.setItem(key, value); } catch { /* private mode */ }
}
