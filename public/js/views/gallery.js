/* The component gallery (#/_/components): every component and presentation,
 * drawn with sample data. Lens files can use any of them, whether or not the
 * folder you opened does. */
import { el } from "../dom.js";
import { href } from "../router.js";
import { renderMarkdown } from "../article/markdown.js";
import {
  badge, chips, clampText, countdown, crumbs, dots, empty, facts, glyph, heatStrip, kbd, legend, levels, meter,
  notice, quote, ring, stat, stateBadge, stateBar, steps, tabs, tag,
} from "../ui/components.js";
import { addDays, today } from "../util.js";
import { BLOCKS, dueBlock } from "./blocks.js";
import { problemsPanel } from "./diagnostics.js";
import { PRESENTATIONS } from "./presentations.js";

const STATES = ["done", "active", "ready", "waiting", "skipped", "dropped", "unknown", "ok", "breach"];

function sampleView() {
  const d = (n) => addDays(today(), n);
  const node = (id, title, status, deps, more = {}) => ({
    id, title, status, state: status, deps, summary: `A short summary of ${title.toLowerCase()}.`, group: more.group || null,
    day: more.day || null, tag: more.tag || null, meta: more.meta || [], badges: more.badges || [], docs: [], lists: [], open: [],
  });
  const nodes = [
    node("outline", "Outline the argument", "done", [], { group: "Draft", day: d(-2), tag: "concept", meta: [{ label: "Owner", value: "Ada" }] }),
    node("sources", "Collect sources", "done", [], { group: "Draft", day: d(-1), tag: "lab" }),
    node("draft", "Write the first draft", "active", ["outline", "sources"], { group: "Draft", day: d(0), badges: [{ text: "2 open questions", tone: "warn" }] }),
    node("figures", "Make the figures", "ready", ["sources"], { group: "Polish", day: d(0), tag: "lab" }),
    node("review", "Peer review", "waiting", ["draft"], { group: "Polish", day: d(1) }),
    node("edit", "Edit for length", "waiting", ["review", "figures"], { group: "Polish", day: d(2) }),
    node("appendix", "Appendix", "dropped", ["draft"], { group: "Polish" }),
    node("submit", "Submit", "waiting", ["edit"], { group: "Ship", day: d(3), tag: "test", badges: [{ text: "1 breach", tone: "bad" }] }),
  ];
  for (const n of nodes) n.open = n.deps.filter((id) => nodes.find((x) => x.id === id)?.state !== "done");
  const counts = {};
  for (const n of nodes) counts[n.state] = (counts[n.state] || 0) + 1;
  return {
    id: "sample/paper", lens: "sample", lensLabel: "Sample", slug: "paper", title: "Write a paper", path: "paper/plan.json",
    noun: ["step", "steps"], presentations: Object.keys(PRESENTATIONS), blocks: [], range: { start: d(-2), end: d(3) },
    due: [{ node: "outline", level: 1, due: d(0) }, { node: "sources", level: 2, due: d(2) }, { node: "outline", level: 3, due: d(5) }],
    nodes, summary: { total: nodes.length, counts, done: counts.done || 0, skipped: 0 },
  };
}

function specimen(name, about, ...demo) {
  return el("figure", { class: "specimen" }, [
    el("figcaption", {}, [el("code", {}, [name]), el("span", {}, [about])]),
    el("div", { class: "specimen-demo" }, demo),
  ]);
}

function group(title, ...items) {
  return el("section", { class: "gallery-group" }, [el("h2", {}, [title]), el("div", { class: "specimens" }, items)]);
}

const wide = (title, body) => el("section", { class: "gallery-group" }, [el("h2", {}, [title]), body]);

function presentations(view) {
  const host = el("div", { class: "gallery-present" });
  const ctx = { selected: "draft", justDone: new Set(), onSelect: () => {} };
  let mode = "graph";
  const draw = () => {
    const p = PRESENTATIONS[mode];
    host.replaceChildren(
      tabs(Object.entries(PRESENTATIONS).map(([k, v]) => ({
        label: v.label, href: href.gallery(), current: k === mode,
        onclick: (ev) => { ev.preventDefault(); mode = k; draw(); },
      })), { label: "Presentation" }),
      el("div", { class: "gallery-canvas" }),
    );
    const canvas = host.querySelector(".gallery-canvas");
    requestAnimationFrame(() => canvas.replaceChildren(p.render(view, { ...ctx, width: canvas.clientWidth - 2, height: 380 })));
  };
  draw();
  return host;
}

export async function renderGallery(host) {
  document.title = "Components";
  const view = sampleView();
  const counts = view.summary.counts;
  const prose = await renderMarkdown([
    "Body text is set in the serif, with `inline code` and [a link](#). 中文正文使用霞鹜文楷，与西文自然混排。",
    "", "## A section heading", "", "> [!NOTE]", "> A callout for something worth noticing.", "",
    "> [!WARNING]", "> A callout for something that can go wrong.", "",
    "| Column | Meaning |", "| --- | --- |", "| state | how far along |", "| deps | what comes first |", "",
    "```js", "const answer = 42; // highlighted", "```", "", "- [x] A finished check", "- [ ] An open check", "",
    "Inline math $e^{i\\pi} + 1 = 0$ renders on demand.",
  ].join("\n"));
  prose.classList.add("prose");

  host.replaceChildren(el("div", { class: "page gallery" }, [
    el("header", { class: "page-head" }, [
      el("h1", {}, ["Components"]),
      el("p", { class: "page-sub" }, ["Everything a lens file can use. Name a presentation in view.presentations, or a block type in view.blocks."]),
    ]),
    wide("Presentations", presentations(view)),
    group("Status",
      specimen("glyph", "Shape carries the state, colour only confirms it.", el("span", { class: "row-of" }, STATES.map((s) => glyph(s, 16)))),
      specimen("stateBadge", "A glyph with its word.", el("span", { class: "row-of" }, ["active", "ready", "waiting", "breach"].map((s) => stateBadge(s)))),
      specimen("dots", "One glyph per item: the shape of a whole view.", dots(view.nodes.map((n) => n.state))),
      specimen("legend", "Explains the glyphs in a graph.", legend(["done", "active", "ready", "waiting", "dropped"])),
    ),
    group("Progress",
      specimen("meter", "One thin line. The quietest progress.", meter(3, 8)),
      specimen("stateBar", "Every state, stacked.", stateBar(counts, view.nodes.length)),
      specimen("ring", "A percentage that needs a little weight.", ring(3, 8)),
      specimen("steps", "A linear path with the current step marked.", steps(view.nodes.slice(0, 6), { current: "draft" })),
      specimen("levels", "How many items sit at each level (spaced review).", levels([4, 2, 3, 0, 1])),
      specimen("heatStrip", "Activity per day.", heatStrip(Array.from({ length: 28 }, (_, i) => ({ date: addDays(today(), i - 27), value: (i * 7) % 5 })))),
      specimen("stat", "A number worth reading on its own.", el("span", { class: "row-of" }, [stat({ label: "done", value: "3/8" }), stat({ label: "problems", value: 2, tone: "bad" })])),
    ),
    group("Labels",
      specimen("badge", "Counts and flags on an item.", el("span", { class: "row-of" }, [badge("2 rules"), badge("1/2 checks", "good"), badge("2 open questions", "warn"), badge("1 breach", "bad")])),
      specimen("tag", "A kind, set as quiet text.", el("span", { class: "row-of" }, [tag("concept"), tag("lab"), tag("test")])),
      specimen("chips", "Links to related items.", chips(view.nodes.slice(0, 3).map((n) => ({ title: n.title, state: n.state, href: "#/_/components" })))),
      specimen("facts", "Key and value pairs. Long hashes shorten.", facts([{ label: "Branch", value: "issue/export", code: true }, { label: "Base", value: "b67339fdb373dddb8b330131c68eb1c02ccfb62b", code: true }])),
      specimen("countdown", "A deadline that knows how close it is.", el("span", { class: "row-of" }, [countdown(addDays(today(), 5)), countdown(addDays(today(), 1)), countdown(addDays(today(), -2)), countdown(today(), { done: true })])),
      specimen("kbd", "A key.", el("span", { class: "row-of" }, [kbd("⌘K"), kbd("/"), kbd("B"), kbd("Esc")])),
    ),
    group("Blocks",
      specimen("text", "view.blocks type text: a labelled passage, clamped.", BLOCKS.text({ label: "Outcome", value: "Explain every step of the method and work each exercise by hand, so the final test holds no surprises. The passage opens when clicked." })),
      specimen("quote", "view.blocks type quote: a passage set apart.", BLOCKS.quote({ label: "Goal", value: "Ship a paper a reviewer can follow in one sitting." })),
      specimen("deadline", "view.blocks type deadline.", BLOCKS.deadline({ value: addDays(today(), 3) })),
      specimen("due", "view.due: spaced review falling due.", dueBlock(view)),
    ),
    group("Structure",
      specimen("crumbs", "Where you are.", crumbs([{ label: "notes", href: "#/" }, { label: "guides" }, { label: "install" }])),
      specimen("tabs", "Sibling documents or presentations.", tabs([{ label: "Spec", href: "#/_/components", current: true }, { label: "Interface", href: "#/_/components" }, { label: "Research", href: "#/_/components" }])),
      specimen("notice", "A one-line message that can link.", notice("Two documents changed while you were away", { href: "#/_/components", ic: "clock" })),
      specimen("clampText", "Long text that opens on click.", clampText("A long passage that would otherwise push everything below it out of view. Click to read the rest. ".repeat(3))),
      specimen("quote", "", quote("Less, but better.", { label: "Principle" })),
      specimen("problems", "Diagnostics, folded into one line.", problemsPanel([{ severity: "error", path: "a/spec.md", message: "spec needs one Status line" }, { severity: "warn", path: "b/interface.md", message: "front matter lists no files" }])),
      specimen("empty", "When there is nothing to show.", empty("Nothing here yet", "Add a file and it appears on its own.", "folder")),
    ),
    wide("Prose", el("div", { class: "gallery-prose" }, [prose])),
  ]));
}
