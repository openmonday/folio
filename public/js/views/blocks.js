/* Header blocks by type. A lens file declares them under `view.blocks`, each
 * with a `type` and a resolved `value`; unknown types are skipped, so a lens
 * file written for a newer page still loads. */
import { el } from "../dom.js";
import { nodeOf } from "../model.js";
import { href } from "../router.js";
import { clampText, countdown, facts, levels, quote } from "../ui/components.js";
import { relDay, today } from "../util.js";

const DONE_WORDS = /^(done|complete|completed|finished|closed)$/i;

export const BLOCKS = {
  /** A labelled passage, clamped to two lines. */
  text: (b) => el("div", { class: "block-text" }, [el("span", { class: "label" }, [b.label]), clampText(String(b.value))]),
  /** A passage set apart, for a goal or a definition. */
  quote: (b) => quote(String(b.value), { label: b.label }),
  /** A due date that counts down; `status` marks it complete. */
  deadline: (b) => countdown(String(b.value), { done: DONE_WORDS.test(String(b.status || "")) }),
  /** Key/value facts; `value` is a list of { label, value }. */
  facts: (b) => (Array.isArray(b.value) ? facts(b.value) : null),
};

/** Inline blocks sit in the subtitle line; the rest stack under the header. */
export const INLINE = new Set(["deadline"]);

export function renderBlock(block) {
  return BLOCKS[block.type]?.(block) ?? null;
}

/** Items falling due (spaced review): levels and the first few that are due. */
export function dueBlock(view) {
  const items = view.due;
  if (!items?.length) return null;
  const now = today();
  const due = items.filter((i) => i.due <= now).sort((a, b) => (a.due < b.due ? -1 : 1));
  const counts = [1, 2, 3, 4, 5].map((l) => items.filter((i) => Math.min(5, i.level) === l).length);
  return el("div", { class: "block-due" }, [
    el("div", { class: "block-due-text" }, [
      el("span", { class: "label" }, ["Review"]),
      el("strong", {}, [due.length ? `${due.length} due` : "Nothing due"]),
      due.length ? el("ul", {}, due.slice(0, 3).map((item) => {
        const node = nodeOf(view, item.node);
        return el("li", {}, [
          node ? el("a", { href: href.item(view, node, "list") }, [node.title]) : item.node,
          el("span", { class: "muted" }, [` · ${relDay(item.due, now)}`]),
        ]);
      })) : null,
    ]),
    levels(counts),
  ]);
}
