/* Multi-file interactive document sequence view: one Markdown file per step,
 * linked via `prev` / `next` front matter. Renders Folio's native right-margin
 * TOC, topbar progress bar, floating review button, inline MCQ & reveal checks,
 * WASD/arrow keyboard navigation, and cross-file localStorage persistence. */
import { el, icon } from "../dom.js";
import { go as navigate, href } from "../router.js";
import { S } from "../state.js";
import { storage, store } from "../util.js";
import { paletteOpen } from "../ui/palette.js";
import { setTopbarProgress } from "../ui/topbar.js";
import { contextState, contextTabs } from "./context.js";
import { bindAnchors } from "./markdown.js";
import { parseSequencePage } from "./sequence-parse.js";
import { createReviewDrawer } from "./sequence-drawer.js";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const typing = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

function loadState(key) {
  let raw = {};
  try { raw = JSON.parse(storage(key) || "{}"); } catch { raw = {}; }
  return {
    answers: raw.answers && typeof raw.answers === "object" ? raw.answers : {},
    revealed: raw.revealed && typeof raw.revealed === "object" ? raw.revealed : {},
    marks: raw.marks && typeof raw.marks === "object" ? raw.marks : {},
  };
}

function renderChecks(path, checks, state, onChange) {
  if (!checks.length) return null;
  const blocks = checks.map((q, qi) => {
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

  return el("section", { class: "seq-checks" }, [
    el("div", { class: "seq-check-head" }, [
      el("h2", { class: "seq-check-title" }, ["Check"]),
      el("span", { class: "seq-check-count" }, [`${checks.length} ${checks.length === 1 ? "question" : "questions"}`]),
    ]),
    ...blocks,
  ]);
}

export function renderSequence(host, scroller, { path, title, contexts, body, sequence, index }) {
  const items = sequence.items;
  const parsed = parseSequencePage(body);
  const storageKey = `folio.seq:${sequence.id}`;
  const state = loadState(storageKey);
  const save = () => store(storageKey, JSON.stringify(state));

  const openPath = (targetPath) => {
    if (!targetPath || targetPath === path) return;
    navigate(href.doc(targetPath));
  };

  // Floating review button in the bottom-right corner
  const flagBadge = el("span", { class: "seq-badge-dot" });
  const reviewFab = el("button", {
    type: "button",
    class: "seq-review-fab",
    title: "Review & flagged items (R)",
    "aria-label": "Review & flagged items",
    onclick: () => drawer.toggle(),
  }, [icon("clipboard", 18), flagBadge]);
  document.body.append(reviewFab);

  const articleEl = el("article", { class: "article seq-article" });
  const tocList = el("ul");
  const tocEl = el("aside", { class: "toc seq-toc", "aria-label": "Sequence contents" }, [
    el("div", { class: "seq-toc-head" }, ["Contents"]),
    tocList,
  ]);

  const drawer = createReviewDrawer({
    seqTitle: sequence.title,
    items,
    getMarks: () => state.marks,
    onJump: (targetPath) => openPath(targetPath),
    onClear: () => {
      state.marks = {};
      save();
      paint();
      drawer.update({ forcePrompt: true });
    },
  });

  function updateChrome() {
    const flagCount = items.filter((it) => state.marks[it.path] === "flag").length;
    flagBadge.textContent = flagCount ? String(flagCount) : "";
    reviewFab.classList.toggle("has-badge", flagCount > 0);
    setTopbarProgress(((index + 1) / items.length) * 100);

    tocList.replaceChildren(
      ...items.map((it, i) => {
        const m = state.marks[it.path];
        const dotCls = m === "ok" ? "seq-toc-dot is-ok" : m === "flag" ? "seq-toc-dot is-flag" : "seq-toc-dot";
        return el("li", {}, [
          el("button", {
            type: "button",
            class: `toc-link seq-toc-link${i === index ? " is-current" : ""}`,
            title: it.title,
            onclick: () => openPath(it.path),
          }, [
            el("span", { class: "seq-toc-label" }, [`${i + 1}. ${it.short}`]),
            el("span", { class: dotCls }),
          ]),
        ]);
      }),
    );
  }

  function paint() {
    const mark = state.marks[path];

    const stepper = el("nav", { class: "seq-stepper", "aria-label": "Section progress" }, items.map((it, i) => {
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
    }));

    const titleEl = el("h1", { class: "doc-title", title: path }, [
      title,
      contexts[0] ? contextState(contexts[0]) : null,
    ]);

    const prose = el("div", { class: "prose" });
    for (const node of parsed.bodyNodes) prose.append(node.cloneNode(true));
    bindAnchors(prose, scroller);

    const checkEl = renderChecks(path, parsed.checks, state, () => {
      save();
      paint();
    });

    const toggleMark = (kind) => {
      state.marks[path] = state.marks[path] === kind ? undefined : kind;
      save();
      paint();
      drawer.update();
    };

    const markStrip = el("section", { class: "seq-mark-strip" }, [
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
    ]);

    articleEl.replaceChildren(
      ...[
        stepper,
        el("div", { class: "seq-kicker-row" }, [
          el("span", { class: "seq-kicker" }, [`Section ${index + 1} of ${items.length}`]),
          el("span", { class: "seq-est" }, [`~${parsed.estMinutes} min`]),
        ]),
        titleEl,
        contexts[0] ? contextTabs(contexts[0], path) : null,
        prose,
        checkEl,
        markStrip,
      ].filter(Boolean),
    );

    updateChrome();
    if (drawer.isOpen()) drawer.update();
  }

  function scrollPage(dir) {
    const step = Math.round(scroller.clientHeight * 0.45);
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    scroller.scrollBy({ top: dir * step, behavior });
  }

  function onKeyDown(ev) {
    if (paletteOpen() || typing(ev.target) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const key = ev.key.toLowerCase();
    if (ev.key === "Escape" && drawer.isOpen()) {
      ev.preventDefault();
      ev.stopPropagation();
      drawer.close();
      return;
    }
    if ((ev.key === "ArrowLeft" || key === "a") && index > 0) {
      ev.preventDefault();
      openPath(items[index - 1].path);
    } else if ((ev.key === "ArrowRight" || key === "d") && index < items.length - 1) {
      ev.preventDefault();
      openPath(items[index + 1].path);
    } else if (key === "w") {
      ev.preventDefault();
      scrollPage(-1);
    } else if (key === "s") {
      ev.preventDefault();
      scrollPage(1);
    } else if (key === "r") {
      ev.preventDefault();
      drawer.toggle();
    }
  }
  window.addEventListener("keydown", onKeyDown, true);

  host.replaceChildren(el("div", { class: "article-page has-toc seq-page" }, [articleEl, tocEl]));
  document.title = `${title} · ${S.model.app}`;
  paint();

  return () => {
    window.removeEventListener("keydown", onKeyDown, true);
    setTopbarProgress(null);
    reviewFab.remove();
    drawer.destroy();
  };
}
