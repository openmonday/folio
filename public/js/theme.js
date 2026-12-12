/* Theme modes: auto (follow the system), light, and dark, cycled by one button. */
import { icon } from "./dom.js";
import { storage, store } from "./util.js";

const KEY = "unfold.theme";
const MODES = ["system", "light", "dark"];
const root = document.documentElement;
const media = window.matchMedia?.("(prefers-color-scheme: dark)") || null;
const ICON = { system: "system", light: "sun", dark: "moon" };
const LABEL = { system: "Auto (follows system)", light: "Light", dark: "Dark" };

let mode = "system";
let button = null;

const resolve = (m) => (m === "system" ? (media?.matches ? "dark" : "light") : m);

function paint() {
  const theme = resolve(mode);
  root.dataset.theme = theme;
  root.dataset.themeMode = mode;
  root.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#1b1b1c" : "#faf9f5");
  if (!button) return;
  const next = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
  button.replaceChildren(icon(ICON[mode], 16));
  button.title = `Theme: ${LABEL[mode]} — click for ${LABEL[next].toLowerCase()}`;
  button.setAttribute("aria-label", button.title);
}

export function initTheme(btn) {
  button = btn;
  const saved = storage(KEY);
  mode = MODES.includes(saved) ? saved : "system";
  paint();
  btn.addEventListener("click", () => {
    mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
    store(KEY, mode);
    paint();
  });
  media?.addEventListener?.("change", () => { if (mode === "system") paint(); });
}
