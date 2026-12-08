/* Floating review popover for an article sequence: status summary across all
 * sections, quick jump to flagged sections, and editable follow-up notes with
 * one-click copy. Matches the floating node-detail card used in plan graphs. */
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
  const okNumEl = el("strong", {}, ["0"]);
  const okTotalEl = el("span", { class: "seq-stat-total" }, [`/ ${items.length}`]);
  const okBarEl = el("div", { class: "seq-stat-fill" });
  const okCell = el("div", { class: "seq-summary-cell is-ok" }, [
    el("div", { class: "seq-stat-head" }, [icon("check", 13), el("span", {}, ["Done"])]),
    el("div", { class: "seq-stat-val" }, [okNumEl, okTotalEl]),
    el("div", { class: "seq-stat-track" }, [okBarEl]),
  ]);

  const flagNumEl = el("strong", {}, ["0"]);
  const flagHintEl = el("span", { class: "seq-stat-sub" }, ["All clear"]);
  const flagCell = el("div", { class: "seq-summary-cell is-flag" }, [
    el("div", { class: "seq-stat-head" }, [icon("flag", 13), el("span", {}, ["Flagged"])]),
    el("div", { class: "seq-stat-val" }, [flagNumEl]),
    flagHintEl,
  ]);

  const flagListEl = el("div", { class: "seq-flag-section" });
  let dirty = false;
  let copiedTimer = null;

  const textarea = el("textarea", {
    class: "seq-prompt-ta",
    id: "seq-review-prompt",
    spellcheck: "false",
    oninput: () => {
      dirty = true;
      resetBtn.hidden = false;
    },
  });

  const resetBtn = el("button", {
    type: "button",
    class: "seq-reset-btn",
    hidden: true,
    onclick: () => {
      dirty = false;
      resetBtn.hidden = true;
      textarea.value = buildSummary(seqTitle, items, getMarks());
    },
  }, ["Reset"]);

  const copyLabel = el("span", {}, ["Copy notes"]);
  const copyIconWrap = el("span", { class: "seq-btn-ico" }, [icon("copy", 14)]);
  const copyBtn = el("button", {
    type: "button",
    class: "seq-btn is-primary",
    onclick: async () => {
      const ok = await copyText(textarea.value);
      const count = items.filter((it) => getMarks()[it.path] === "flag").length;
      if (ok) {
        copyIconWrap.replaceChildren(icon("check", 14));
        copyLabel.textContent = "Copied";
        copyBtn.classList.add("is-copied");
        clearTimeout(copiedTimer);
        copiedTimer = setTimeout(() => {
          copyIconWrap.replaceChildren(icon("copy", 14));
          copyLabel.textContent = "Copy notes";
          copyBtn.classList.remove("is-copied");
        }, 1600);
      }
      toast(ok
        ? (count ? `Copied ${count} flagged item${count === 1 ? "" : "s"} to clipboard` : "Copied summary to clipboard")
        : "Copy failed — select the text manually");
    },
  }, [copyIconWrap, copyLabel]);

  const clearBtn = el("button", {
    type: "button",
    class: "seq-btn is-ghost",
    onclick: () => {
      dirty = false;
      resetBtn.hidden = true;
      onClear();
      toast("Cleared all marks");
    },
  }, ["Clear marks"]);

  const drawer = el("aside", { class: "seq-drawer", "aria-label": "Review" }, [
    el("div", { class: "seq-drawer-head" }, [
      el("div", { class: "seq-drawer-title" }, [
        el("h2", {}, ["Review"]),
        seqTitle ? el("span", { class: "seq-drawer-sub" }, [seqTitle]) : null,
      ]),
      el("button", {
        type: "button",
        class: "icon-btn",
        title: "Close (Esc)",
        "aria-label": "Close",
        onclick: () => close(),
      }, [icon("x", 16)]),
    ]),
    el("div", { class: "seq-drawer-body" }, [
      el("div", { class: "seq-summary-bar" }, [okCell, flagCell]),
      flagListEl,
      el("div", { class: "seq-prompt-wrap" }, [
        el("div", { class: "seq-prompt-head" }, [
          el("label", { for: "seq-review-prompt" }, ["Follow-up notes"]),
          el("div", { class: "seq-prompt-meta" }, [
            el("span", { class: "seq-prompt-hint" }, ["Editable before copying"]),
            resetBtn,
          ]),
        ]),
        textarea,
      ]),
    ]),
    el("div", { class: "seq-drawer-foot" }, [copyBtn, clearBtn]),
  ]);

  document.body.append(drawer);

  function update({ forcePrompt = false } = {}) {
    const marks = getMarks();
    const okCount = items.filter((it) => marks[it.path] === "ok").length;
    const flagged = items.map((item, i) => ({ item, i })).filter(({ item }) => marks[item.path] === "flag");
    const total = items.length;
    const pct = total ? Math.round((okCount / total) * 100) : 0;

    okNumEl.textContent = String(okCount);
    okTotalEl.textContent = `/ ${total}`;
    okBarEl.style.width = `${pct}%`;
    okCell.classList.toggle("is-complete", total > 0 && okCount === total);

    flagNumEl.textContent = String(flagged.length);
    flagCell.classList.toggle("has-flags", flagged.length > 0);
    flagHintEl.textContent = flagged.length
      ? `${flagged.length} to revisit`
      : "All clear";

    clearBtn.disabled = okCount === 0 && flagged.length === 0;

    if (flagged.length) {
      flagListEl.replaceChildren(
        el("div", { class: "seq-section-label" }, [
          el("span", {}, ["Flagged sections"]),
          el("span", { class: "seq-section-count" }, [String(flagged.length)]),
        ]),
        el("div", { class: "seq-flag-list" }, flagged.map(({ item, i }) => el("button", {
          type: "button",
          class: "seq-flag-chip",
          onclick: () => { onJump(item.path); close(); },
        }, [
          el("span", { class: "seq-flag-idx" }, [String(i + 1)]),
          el("span", { class: "seq-flag-name" }, [item.short]),
          el("span", { class: "seq-flag-go" }, [icon("arrowRight", 13)]),
        ]))),
      );
    } else {
      flagListEl.replaceChildren(
        el("div", { class: "seq-empty-note" }, [
          el("span", { class: "seq-empty-ico" }, [icon("flag", 14)]),
          el("div", { class: "seq-empty-copy" }, [
            el("strong", {}, ["No flagged sections"]),
            el("span", {}, ['Mark any section with "Flag" to collect it here.']),
          ]),
        ]),
      );
    }

    if (!dirty || forcePrompt) {
      textarea.value = buildSummary(seqTitle, items, marks);
      dirty = false;
      resetBtn.hidden = true;
    }
  }

  function open() {
    update();
    drawer.classList.add("is-open");
  }

  function close() {
    drawer.classList.remove("is-open");
  }

  const isOpen = () => drawer.classList.contains("is-open");
  const toggle = () => (isOpen() ? close() : open());
  const destroy = () => { clearTimeout(copiedTimer); drawer.remove(); };

  return { open, close, toggle, isOpen, update, destroy };
}
