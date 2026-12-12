/* Hash routes. The URL always names what is on screen, so any view or
 * document can be bookmarked or shared:
 *
 *   #/                         overview
 *   #/doc/<path>               a Markdown document
 *   #/<lens>                   every view of one kind (or the only one)
 *   #/<lens>/<view>            one view
 *   #/<lens>/<view>/<node>     one view with a node selected
 *   #/_/components             the component gallery
 *   …?v=graph|list|…           presentation of the view
 */
import { decodePath, encodePath } from "./util.js";

export function parseHash(hash = location.hash) {
  const [pathPart, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const mode = new URLSearchParams(query).get("v");
  const parts = pathPart.split("/").filter(Boolean);
  if (!parts.length) return { name: "overview" };
  if (parts[0] === "doc") {
    const path = decodePath(parts.slice(1).join("/"));
    return path ? { name: "doc", path } : { name: "overview" };
  }
  if (parts[0] === "_") return parts[1] === "components" ? { name: "gallery" } : { name: "overview" };
  const lens = decodePath(parts[0]);
  if (parts.length === 1) return { name: "lens", lens };
  return {
    name: "view",
    lens,
    slug: decodePath(parts[1]),
    node: parts.length > 2 ? decodePath(parts.slice(2).join("/")) : null,
    mode,
  };
}

const q = (mode) => (mode ? `?v=${mode}` : "");

export const href = {
  overview: () => "#/",
  gallery: () => "#/_/components",
  doc: (path) => `#/doc/${encodePath(path)}`,
  // Opening an item means reading its primary document. An explicit view/node
  // route always means inspecting it, even when a document exists.
  item: (view, node, mode = null) => {
    const path = node.docs[0]?.path;
    return path ? href.doc(path) : href.view(view, node.id, mode);
  },
  lens: (lens) => `#/${encodeURIComponent(lens)}`,
  view: (view, node = null, mode = null) =>
    `#/${encodeURIComponent(view.lens)}/${encodeURIComponent(view.slug)}${node ? `/${encodePath(node)}` : ""}${q(mode)}`,
};

export function go(hash, { replace = false } = {}) {
  if (location.hash === hash) return window.dispatchEvent(new HashChangeEvent("hashchange"));
  if (replace) history.replaceState(null, "", hash);
  else location.hash = hash;
  if (replace) window.dispatchEvent(new HashChangeEvent("hashchange"));
}
