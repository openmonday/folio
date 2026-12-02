/* A lens with several views: pick one. */
import { el } from "../dom.js";
import { href } from "../router.js";
import { shape } from "../ui/components.js";

/** One view as a row: its title and the shape of its items. */
export function viewRow(view) {
  return el("li", {}, [el("a", { class: "view-row", href: href.view(view) }, [
    el("span", { class: "view-row-title" }, [view.title]),
    shape(view.nodes.map((n) => n.state)),
  ])]);
}

export function renderCollection(host, group) {
  document.title = group.label;
  host.replaceChildren(el("div", { class: "page" }, [
    el("header", { class: "page-head" }, [el("h1", {}, [group.label])]),
    el("ul", { class: "view-rows" }, group.views.map(viewRow)),
  ]));
}
