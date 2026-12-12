/* The product name lives here and nowhere else. The CLI, state directory,
 * environment variables, and page title all derive from it; `package.json`
 * carries the matching `name` and `bin`. */
export const BRAND = Object.freeze({
  name: "unfold",
  tagline: "See the structure in your files.",
  env: Object.freeze({ state: "UNFOLD_STATE_DIR" }),
});
