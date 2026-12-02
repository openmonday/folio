/* Scanner findings: one quiet line that opens into the list. */
import { el, icon } from "../dom.js";
import { href } from "../router.js";
import { hasDoc } from "../model.js";

export function problemsPanel(list, { open = false } = {}) {
  if (!list.length) return null;
  const errors = list.some((d) => d.severity === "error");
  const summary = errors ? "Problems" : "Warnings";
  return el("details", { class: "problems", "data-worst": errors ? "error" : "warn", open: open ? "" : null }, [
    el("summary", {}, [icon("alert", 14), el("span", {}, [summary]), icon("chevronDown", 13, { class: "icon caret" })]),
    el("ul", {}, list.map((d) => el("li", { "data-severity": d.severity }, [
      el("span", { class: "problem-msg" }, [d.message.charAt(0).toUpperCase() + d.message.slice(1)]),
      hasDoc(d.path) ? el("a", { class: "problem-where", href: href.doc(d.path) }, [d.path]) : el("span", { class: "problem-where" }, [d.path]),
    ]))),
  ]);
}
