/* Slide-over review drawer for a document sequence: status summary across all
 * pages in the sequence, quick jump to flagged pages, and an editable summary
 * text with one-click copy. */
import { el, icon } from "../dom.js";
import { toast } from "../live.js";

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;opacity:0;";
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { /* ignore */ }
    ta.remove();
    return ok;
  }
}

function buildSummary(seqTitle, items, marks) {
  const flagged = items.map((item, i) => ({ item, i })).filter(({ item }) => marks[item.path] === "flag");
  if (!flagged.length) {
    return `Finished all ${items.length} sections of "${seqTitle}" with no flagged items.`;
  }
  const lines = [
    `Review notes for "${seqTitle}" — questions on the following sections:`,
    "",
  ];
  for (const { item, i } of flagged) {
    lines.push(`[Section ${i + 1} · ${item.title}] (${item.path})`);
    lines.push("- Question: (add details here)");
    lines.push("");
  }
  lines.push("Please address each point with concrete examples and intuition.");
  return lines.join("\n");
}

export function createReviewDrawer({ seqTitle, items, getMarks, onJump, onClear }) {
  const scrim = el("div", { class: "seq-scrim", onclick: () => close() });
  const okCountEl = el("strong", {}, ["0"]);
  const flagCountEl = el("strong", {}, ["0"]);
  const flagListEl = el("div", { class: "seq-flag-list" });
  let dirty = false;

  const textarea = el("textarea", {
    class: "seq-prompt-ta",
    id: "seq-review-prompt",
    oninput: () => { dirty = true; },
  });

  const copyBtn = el("button", {
    type: "button",
    class: "seq-btn is-primary",
    onclick: async () => {
      const ok = await copyText(textarea.value);
      const count = items.filter((it) => getMarks()[it.path] === "flag").length;
      toast(ok
        ? (count ? `Copied ${count} flagged item${count === 1 ? "" : "s"} to clipboard` : "Copied summary to clipboard")
        : "Copy failed — select the text manually");
    },
  }, ["Copy"]);

  const clearBtn = el("button", {
    type: "button",
    class: "seq-btn",
    onclick: () => {
      dirty = false;
      onClear();
      toast("Cleared all marks");
    },
  }, ["Clear marks"]);

  const drawer = el("aside", { class: "seq-drawer", "aria-label": "Review" }, [
    el("div", { class: "seq-drawer-head" }, [
      el("h2", {}, ["Review"]),
      el("button", {
        type: "button",
        class: "icon-btn",
        title: "Close (Esc)",
        "aria-label": "Close",
        onclick: () => close(),
      }, [icon("x", 16)]),
    ]),
    el("div", { class: "seq-drawer-body" }, [
      el("div", { class: "seq-summary-bar" }, [
        el("div", { class: "seq-summary-cell is-ok" }, [el("span", {}, ["Done"]), okCountEl]),
        el("div", { class: "seq-summary-cell is-flag" }, [el("span", {}, ["Flagged"]), flagCountEl]),
      ]),
      flagListEl,
      el("div", { class: "seq-prompt-wrap" }, [
        el("label", { for: "seq-review-prompt" }, ["Follow-up notes (edit before copying if needed)"]),
        textarea,
      ]),
    ]),
    el("div", { class: "seq-drawer-foot" }, [copyBtn, clearBtn]),
  ]);

  document.body.append(scrim, drawer);

  function update({ forcePrompt = false } = {}) {
    const marks = getMarks();
    const okCount = items.filter((it) => marks[it.path] === "ok").length;
    const flagged = items.map((item, i) => ({ item, i })).filter(({ item }) => marks[item.path] === "flag");

    okCountEl.textContent = `${okCount} / ${items.length}`;
    flagCountEl.textContent = String(flagged.length);

    if (flagged.length) {
      flagListEl.replaceChildren(
        ...flagged.map(({ item, i }) => el("button", {
          type: "button",
          class: "seq-flag-chip",
          onclick: () => { onJump(item.path); close(); },
        }, [el("span", {}, [`${i + 1}. ${item.short}`]), el("span", { class: "seq-flag-go" }, ["Jump →"])])),
      );
    } else {
      flagListEl.replaceChildren(
        el("div", { class: "seq-empty-note" }, [
          'No flagged sections yet. Mark any section with "Flag" to collect it here.',
        ]),
      );
    }

    if (!dirty || forcePrompt) {
      textarea.value = buildSummary(seqTitle, items, marks);
      dirty = false;
    }
  }

  function open() {
    update();
    drawer.classList.add("is-open");
    scrim.classList.add("is-open");
  }

  function close() {
    drawer.classList.remove("is-open");
    scrim.classList.remove("is-open");
  }

  const isOpen = () => drawer.classList.contains("is-open");
  const toggle = () => (isOpen() ? close() : open());
  const destroy = () => { scrim.remove(); drawer.remove(); };

  return { open, close, toggle, isOpen, update, destroy };
}
