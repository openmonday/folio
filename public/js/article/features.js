/* Composable article enhancements configured via `view.article` in a lens file:
 *   - "stepper": progress bar, step pills, reading-time kicker, and A/D/arrow navigation
 *   - "checks":  parses `## Check` / `## Quiz` into interactive MCQ and reveal cards
 *   - "review":  Done / Flag section marks, floating review button, and slide-over drawer
 *
 * All enhancements mount onto the single `renderArticle` skeleton so there is
 * never a second duplicated article renderer. */
import { el, icon } from "../dom.js";
import { go as navigate, href } from "../router.js";
import { storage, store } from "../util.js";
import { paletteOpen } from "../ui/palette.js";
import { setTopbarProgress } from "../ui/topbar.js";
import { parseSequencePage } from "./sequence-parse.js";
import { createReviewDrawer } from "./sequence-drawer.js";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const typing = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

function shortTitle(title) {
  const idx = title.search(/[:\uff1a]/);
  return idx > 0 ? title.slice(0, idx).trim() : title;
}

function loadState(key) {
  let raw = {};
  try { raw = JSON.parse(storage(key) || "{}"); } catch { raw = {}; }
  return {
    answers: raw.answers && typeof raw.answers === "object" ? raw.answers : {},
    revealed: raw.revealed && typeof raw.revealed === "object" ? raw.revealed : {},
    marks: raw.marks && typeof raw.marks === "object" ? raw.marks : {},
  };
}

function viewItems(view) {
  return (view?.nodes || [])
    .map((n) => ({
      path: n.docs?.[0]?.path,
      title: n.title,
      short: shortTitle(n.title),
      id: n.id,
    }))
    .filter((it) => it.path);
}

function renderCheckBlocks(path, checks, state, onChange) {
  return checks.map((q, qi) => {
    const qKey = `${path}:${qi}`;
    const qTitle = el("div", { class: "seq-q-text" });
    qTitle.innerHTML = q.qHtml;

    if (q.type === "mcq") {
      const chosen = state.answers[qKey];
      const options = q.options.map((optHtml, oi) => {
        let cls = "seq-option";
        if (chosen !== undefined) {
          if (oi === q.answer) cls += " is-correct";
          else if (oi === chosen) cls += " is-wrong";
        }
        const optText = el("span", { class: "seq-opt-body" });
        optText.innerHTML = optHtml;
        return el("button", {
          type: "button",
          class: cls,
          onclick: () => {
            state.answers[qKey] = oi;
            onChange();
          },
        }, [el("span", { class: "seq-opt-key" }, [LETTERS[oi] || String(oi + 1)]), optText]);
      });

      let feedback = null;
      if (chosen !== undefined) {
        const isRight = chosen === q.answer;
        const whyWrap = el("div", { class: `seq-feedback ${isRight ? "is-ok" : "is-err"}` }, [
          el("strong", {}, [isRight ? "Correct: " : "Explanation: "]),
        ]);
        whyWrap.append(q.whyNodes.cloneNode(true));
        feedback = whyWrap;
      }

      return el("div", { class: "seq-q-block" }, [
        el("div", { class: "seq-q-head" }, [
          el("span", { class: "seq-q-num" }, [String(qi + 1).padStart(2, "0")]),
          qTitle,
        ]),
        el("div", { class: "seq-options" }, options),
        feedback,
      ]);
    }

    const isOpen = !!state.revealed[qKey];
    let answerBox = null;
    if (isOpen) {
      answerBox = el("div", { class: "seq-reveal-answer" });
      answerBox.append(q.answerNodes.cloneNode(true));
    }
    return el("div", { class: "seq-q-block" }, [
      el("div", { class: "seq-q-head" }, [
        el("span", { class: "seq-q-num" }, [String(qi + 1).padStart(2, "0")]),
        qTitle,
      ]),
      el("div", { class: "seq-reveal-wrap" }, [
        el("button", {
          type: "button",
          class: `seq-reveal-btn${isOpen ? " is-open" : ""}`,
          onclick: () => {
            state.revealed[qKey] = !state.revealed[qKey];
            onChange();
          },
        }, [el("span", { class: "seq-reveal-caret" }, [isOpen ? "▾" : "▸"]), isOpen ? "Hide answer" : "Reveal answer"]),
        answerBox,
      ]),
    ]);
  });
}

/**
 * Resolve and mount article features requested by any owning view's `article`
 * list. Returns `{ bodyNodes, beforeTitle, afterProse, hidePager, cleanup }`.
 */
export function mountArticleFeatures({ path, body, scroller, contexts }) {
  const ctx = contexts.find((c) => Array.isArray(c.view.article) && c.view.article.length);
  if (!ctx) return null;

  const enabled = new Set(ctx.view.article);
  const view = ctx.view;
  const items = viewItems(view);
  const index = items.findIndex((it) => it.path === path);
  const hasStepper = enabled.has("stepper") && index !== -1 && items.length > 0;
  const hasChecks = enabled.has("checks");
  const hasReview = enabled.has("review") && items.length > 0;
  if (!hasStepper && !hasChecks && !hasReview) return null;

  const storageKey = `unfold.seq:${view.id}`;
  const state = loadState(storageKey);
  const save = () => store(storageKey, JSON.stringify(state));

  const parsed = hasChecks || hasStepper ? parseSequencePage(body) : null;
  const bodyNodes = hasChecks ? parsed.bodyNodes : [...body.childNodes];
  const beforeTitle = [];
  const afterProse = [];
  const painters = [];
  const cleanups = [];

  const openPath = (targetPath) => {
    if (!targetPath || targetPath === path) return;
    navigate(href.doc(targetPath));
  };

  if (hasStepper) {
    const stepperEl = el("nav", { class: "seq-stepper", "aria-label": "Section progress" });
    beforeTitle.push(
      stepperEl,
      el("div", { class: "seq-kicker-row" }, [
        el("span", { class: "seq-kicker" }, [`Section ${index + 1} of ${items.length}`]),
        el("span", { class: "seq-est" }, [`~${parsed.estMinutes} min`]),
      ]),
    );
    setTopbarProgress(((index + 1) / items.length) * 100);
    cleanups.push(() => setTopbarProgress(null));

    painters.push(() => {
      stepperEl.replaceChildren(
        ...items.map((it, i) => {
          const cls = ["seq-step-pill"];
          if (state.marks[it.path] === "ok") cls.push("is-ok");
          else if (state.marks[it.path] === "flag") cls.push("is-flag");
          if (i === index) cls.push("is-active");
          return el("button", {
            type: "button",
            class: cls.join(" "),
            title: `${i + 1}. ${it.title}`,
            onclick: () => openPath(it.path),
          });
        }),
      );
    });
  }

  if (hasChecks && parsed.checks.length) {
    const checkBody = el("div", { class: "seq-check-list" });
    afterProse.push(el("section", { class: "seq-checks" }, [
      el("div", { class: "seq-check-head" }, [
        el("h2", { id: parsed.checkId || "check", class: "seq-check-title" }, ["Check"]),
        el("span", { class: "seq-check-count" }, [`${parsed.checks.length} ${parsed.checks.length === 1 ? "question" : "questions"}`]),
      ]),
      checkBody,
    ]));
    painters.push(() => {
      checkBody.replaceChildren(
        ...renderCheckBlocks(path, parsed.checks, state, () => {
          save();
          paint();
        }),
      );
    });
  }

  let drawer = null;
  if (hasReview) {
    const flagBadge = el("span", { class: "seq-badge-dot" });
    const reviewFab = el("button", {
      type: "button",
      class: "seq-review-fab",
      title: "Review & flagged items (R)",
      "aria-label": "Review & flagged items",
      onclick: () => drawer.toggle(),
    }, [icon("clipboard", 18), flagBadge]);
    document.body.append(reviewFab);

    drawer = createReviewDrawer({
      seqTitle: view.title,
      items,
      currentPath: path,
      getMarks: () => state.marks,
      onJump: (targetPath) => openPath(targetPath),
      onClear: () => {
        state.marks = {};
        save();
        paint();
        drawer.update({ forcePrompt: true });
      },
      onOpenChange: (open) => {
        reviewFab.classList.toggle("is-open", open);
        reviewFab.setAttribute("aria-expanded", String(open));
      },
    });

    const markStrip = el("section", { class: "seq-mark-strip" });
    afterProse.push(markStrip);

    const toggleMark = (kind) => {
      state.marks[path] = state.marks[path] === kind ? undefined : kind;
      save();
      paint();
      drawer.update();
    };

    painters.push(() => {
      const mark = state.marks[path];
      markStrip.replaceChildren(
        el("span", { class: "seq-mark-prompt" }, ["Mark this section"]),
        el("div", { class: "seq-mark-btns" }, [
          el("button", {
            type: "button",
            class: `seq-mbtn is-ok${mark === "ok" ? " is-on" : ""}`,
            onclick: () => toggleMark("ok"),
          }, ["✓ Done"]),
          el("button", {
            type: "button",
            class: `seq-mbtn is-flag${mark === "flag" ? " is-on" : ""}`,
            onclick: () => toggleMark("flag"),
          }, ["? Flag"]),
        ]),
      );
      const flagCount = items.filter((it) => state.marks[it.path] === "flag").length;
      flagBadge.textContent = flagCount ? String(flagCount) : "";
      reviewFab.classList.toggle("has-badge", flagCount > 0);
      if (drawer.isOpen()) drawer.update();
    });

    cleanups.push(() => {
      reviewFab.remove();
      drawer.destroy();
    });
  }

  if (hasStepper || hasReview) {
    const scrollPage = (dir) => {
      const step = Math.round(scroller.clientHeight * 0.45);
      const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      scroller.scrollBy({ top: dir * step, behavior });
    };
    const onKeyDown = (ev) => {
      if (paletteOpen() || typing(ev.target) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const key = ev.key.toLowerCase();
      if (drawer && ev.key === "Escape" && drawer.isOpen()) {
        ev.preventDefault();
        ev.stopPropagation();
        drawer.close();
        return;
      }
      if (hasStepper && (ev.key === "ArrowLeft" || key === "a") && index > 0) {
        ev.preventDefault();
        openPath(items[index - 1].path);
      } else if (hasStepper && (ev.key === "ArrowRight" || key === "d") && index < items.length - 1) {
        ev.preventDefault();
        openPath(items[index + 1].path);
      } else if (hasStepper && key === "w") {
        ev.preventDefault();
        scrollPage(-1);
      } else if (hasStepper && key === "s") {
        ev.preventDefault();
        scrollPage(1);
      } else if (drawer && key === "r") {
        ev.preventDefault();
        drawer.toggle();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    cleanups.push(() => window.removeEventListener("keydown", onKeyDown, true));
  }

  function paint() {
    for (const fn of painters) fn();
  }
  paint();

  return {
    bodyNodes,
    beforeTitle,
    afterProse,
    hidePager: hasStepper,
    cleanup: () => { for (const fn of cleanups) fn(); },
  };
}
