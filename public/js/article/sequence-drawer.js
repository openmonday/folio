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
    const okCount = items.filter((it) => marks[it.path] === "ok").length;
    if (okCount === items.length) {
      return `Finished all ${items.length} sections of "${seqTitle}" with no flagged items.`;
    }
    if (okCount > 0) {
      return `Reviewed ${okCount} of ${items.length} sections of "${seqTitle}" with no flagged items.`;
    }
    return `No flagged items yet in "${seqTitle}" (${items.length} sections).`;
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

function sectionStatusLabel(mark, isCurrent) {
  if (mark === "ok") return isCurrent ? "Done · current" : "Done";
  if (mark === "flag") return isCurrent ? "Flagged · current" : "Flagged";
  return isCurrent ? "Current" : "Unmarked";
}

export function createReviewDrawer({ seqTitle, items, currentPath, getMarks, onJump, onClear, onOpenChange }) {
  const okNumEl = el("strong", {}, ["0"]);
  const okTotalEl = el("span", {}, [`/${items.length} done`]);
  const okStatEl = el("span", { class: "seq-stat-item is-ok" }, [
    icon("check", 12),
    el("span", {}, [okNumEl, okTotalEl]),
  ]);

  const flagStatEl = el("span", { class: "seq-stat-item is-flag" });
  const pctEl = el("span", { class: "seq-stat-pct" }, ["0%"]);
  const segBarEl = el("nav", { class: "seq-seg-bar", "aria-label": "Sections" });

  const flagListEl = el("section", { class: "seq-drawer-sec seq-flag-section" });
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
    class: "btn btn-quiet seq-reset-btn",
    hidden: true,
    onclick: () => {
      dirty = false;
      resetBtn.hidden = true;
      textarea.value = buildSummary(seqTitle, items, getMarks());
    },
  }, ["Reset"]);

  const copyLabel = el("span", {}, ["Copy notes"]);
  const copyIconWrap = el("span", { class: "seq-btn-ico" }, [icon("copy", 13)]);
  const copyBtn = el("button", {
    type: "button",
    class: "btn btn-primary seq-copy-btn",
    onclick: async () => {
      const ok = await copyText(textarea.value);
      const count = items.filter((it) => getMarks()[it.path] === "flag").length;
      if (ok) {
        copyIconWrap.replaceChildren(icon("check", 13));
        copyLabel.textContent = "Copied";
        copyBtn.classList.add("is-copied");
        clearTimeout(copiedTimer);
        copiedTimer = setTimeout(() => {
          copyIconWrap.replaceChildren(icon("copy", 13));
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
    class: "btn btn-quiet seq-clear-btn",
    onclick: () => {
      dirty = false;
      resetBtn.hidden = true;
      onClear();
      toast("Cleared all marks");
    },
  }, ["Clear marks"]);

  const drawer = el("aside", { class: "seq-drawer", "aria-label": "Review" }, [
    el("header", { class: "seq-drawer-head" }, [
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
      }, [icon("x", 15)]),
    ]),
    el("div", { class: "seq-drawer-body" }, [
      el("div", { class: "seq-progress" }, [
        el("div", { class: "seq-stats" }, [
          okStatEl,
          el("span", { class: "seq-stat-sep", "aria-hidden": "true" }, ["·"]),
          flagStatEl,
          pctEl,
        ]),
        segBarEl,
      ]),
      flagListEl,
      el("section", { class: "seq-drawer-sec seq-prompt-wrap" }, [
        el("div", { class: "seq-sec-head" }, [
          el("label", { for: "seq-review-prompt" }, ["Follow-up notes"]),
          resetBtn,
        ]),
        textarea,
      ]),
    ]),
    el("footer", { class: "seq-drawer-foot" }, [clearBtn, copyBtn]),
  ]);

  document.body.append(drawer);

  function update({ forcePrompt = false } = {}) {
    const marks = getMarks();
    const okCount = items.filter((it) => marks[it.path] === "ok").length;
    const flagged = items.map((item, i) => ({ item, i })).filter(({ item }) => marks[item.path] === "flag");
    const total = items.length;
    const pct = total ? Math.round((okCount / total) * 100) : 0;

    okNumEl.textContent = String(okCount);
    okTotalEl.textContent = `/${total} done`;
    okStatEl.classList.toggle("has-val", okCount > 0);
    okStatEl.classList.toggle("is-complete", total > 0 && okCount === total);

    flagStatEl.classList.toggle("has-flags", flagged.length > 0);
    if (flagged.length) {
      flagStatEl.replaceChildren(
        icon("flag", 12),
        el("span", {}, [el("strong", {}, [String(flagged.length)]), " flagged"]),
      );
    } else {
      flagStatEl.replaceChildren(el("span", {}, ["All clear"]));
    }

    pctEl.textContent = total > 0 && okCount === total ? "Complete" : `${pct}%`;
    pctEl.classList.toggle("is-complete", total > 0 && okCount === total);

    segBarEl.replaceChildren(
      ...items.map((item, i) => {
        const mark = marks[item.path];
        const isCurrent = item.path === currentPath;
        const cls = ["seq-seg"];
        if (mark === "ok") cls.push("is-ok");
        else if (mark === "flag") cls.push("is-flag");
        if (isCurrent) cls.push("is-current");
        return el("button", {
          type: "button",
          class: cls.join(" "),
          title: `${i + 1}. ${item.title} — ${sectionStatusLabel(mark, isCurrent)}`,
          "aria-label": `Section ${i + 1}: ${item.title} (${sectionStatusLabel(mark, isCurrent)})`,
          onclick: () => { onJump(item.path); close(); },
        }, [el("span", { class: "seq-seg-track" })]);
      }),
    );

    clearBtn.disabled = okCount === 0 && flagged.length === 0;

    if (flagged.length) {
      flagListEl.replaceChildren(
        el("div", { class: "seq-sec-head" }, [
          el("h3", {}, ["Flagged sections"]),
          el("span", { class: "seq-sec-count" }, [String(flagged.length)]),
        ]),
        el("div", { class: "seq-flag-list" }, flagged.map(({ item, i }) => el("button", {
          type: "button",
          class: "seq-flag-row",
          onclick: () => { onJump(item.path); close(); },
        }, [
          el("span", { class: "seq-flag-ico" }, [icon("flag", 12)]),
          el("span", { class: "seq-flag-idx" }, [String(i + 1).padStart(2, "0")]),
          el("span", { class: "seq-flag-name" }, [item.short]),
          el("span", { class: "seq-flag-go" }, [icon("arrowRight", 13)]),
        ]))),
      );
    } else {
      flagListEl.replaceChildren(
        el("p", { class: "seq-flag-empty" }, [
          icon("flag", 13),
          el("span", {}, ['No flagged sections — mark any section with "Flag" to collect it here.']),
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
    onOpenChange?.(true);
  }

  function close() {
    drawer.classList.remove("is-open");
    onOpenChange?.(false);
  }

  const isOpen = () => drawer.classList.contains("is-open");
  const toggle = () => (isOpen() ? close() : open());
  const destroy = () => { clearTimeout(copiedTimer); drawer.remove(); };

  return { open, close, toggle, isOpen, update, destroy };
}
