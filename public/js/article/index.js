/* A document page: location, title, its place in a view, the body, and
 * previous / next links. */
import { S } from "../state.js";
import { el, icon } from "../dom.js";
import { href } from "../router.js";
import { contextsFor, siblingsOf } from "../model.js";
import { empty, facts } from "../ui/components.js";
import { baseName } from "../util.js";
import { contextState, contextTabs, trimTitle } from "./context.js";
import { bindAnchors, renderMarkdown } from "./markdown.js";
import { renderSequence } from "./sequence.js";
import { buildToc } from "./toc.js";

let seq = 0;

const stem = (p) => baseName(p).replace(/\.(md|markdown)$/i, "");
const HEADER = /^([A-Za-z][A-Za-z ]{0,30}):[ \t]+(\S.*)$/;
const KNOWN_KEYS = /^(status|blocked by|branch|base|owner|author|date|tags?|type|kind|due)$/i;

/**
 * Lift the `Key: value` lines under the title out of the body. Written as
 * Markdown they run together into one paragraph; shown as facts they read.
 */
export function liftHeader(md) {
  const lines = md.split(/\r?\n/);
  let fence = false;
  const h1 = lines.findIndex((l) => {
    if (/^(```|~~~)/.test(l)) fence = !fence;
    return !fence && /^#\s/.test(l);
  });
  if (h1 === -1) return { md, fields: [] };
  let i = h1 + 1;
  while (i < lines.length && !lines[i].trim()) i += 1;
  const start = i;
  const fields = [];
  while (i < lines.length && HEADER.test(lines[i])) {
    const [, label, value] = lines[i].match(HEADER);
    fields.push({ label: label.trim(), value: value.trim() });
    i += 1;
  }
  const ends = i >= lines.length || !lines[i].trim();
  if (!ends || !fields.length || (fields.length < 2 && !KNOWN_KEYS.test(fields[0].label))) return { md, fields: [] };
  lines.splice(start, i - start);
  return { md: lines.join("\n"), fields };
}

function properties(meta) {
  const entries = Object.entries(meta || {}).filter(([, v]) => v != null && v !== "");
  if (!entries.length) return null;
  return el("details", { class: "props" }, [
    el("summary", {}, [`Properties`, icon("chevronDown", 13, { class: "icon caret" })]),
    facts(entries.map(([label, v]) => (Array.isArray(v) ? { label, values: v.map(String), code: true } : { label, value: String(v) })), { stacked: true }),
  ]);
}

function pager(path) {
  const { prev, next } = siblingsOf(path);
  if (!prev && !next) return null;
  const link = (d, dir) => (d ? el("a", { class: `pager-link is-${dir}`, href: href.doc(d.path), rel: dir }, [
    el("span", { class: "label" }, [dir === "prev" ? "Previous" : "Next"]),
    el("span", { class: "pager-title" }, [stem(d.path)]),
  ]) : el("span"));
  return el("nav", { class: "pager", "aria-label": "Neighbouring documents" }, [link(prev, "prev"), link(next, "next")]);
}

export async function renderArticle(host, scroller) {
  const mine = ++seq;
  const doc = S.doc;
  const path = S.route.path;
  if (!doc || doc.error) {
    host.replaceChildren(el("div", { class: "page narrow" }, [
      empty("Can’t open this document", doc?.error ? "It may have moved or been deleted." : "Loading…", "alert"),
    ]));
    return;
  }

  const contexts = contextsFor(path);
  const { md, fields } = liftHeader(doc.md);
  let body;
  try {
    body = await renderMarkdown(md, { basePath: path });
  } catch (err) {
    body = el("div", {}, [
      el("p", { class: "parse-error" }, ["This document could not be rendered; showing its source instead."]),
      el("pre", {}, [el("code", {}, [doc.md])]),
    ]);
    console.error(err);
  }
  if (mine !== seq) return;

  // The first H1 is the page title; the body starts below it.
  const h1 = body.querySelector("h1");
  const raw = h1 ? h1.textContent.replace(/#$/, "").trim() : stem(path);
  const title = contexts.length ? trimTitle(raw, contexts[0], path) : raw;
  if (h1) h1.remove();

  const seqRef = S.model?.sequences?.byPath?.[path];
  if (seqRef) {
    const sequence = S.model.sequences.list.find((s) => s.id === seqRef.seqId);
    if (sequence) {
      const cleanup = renderSequence(host, scroller, { path, title, contexts, body, sequence, index: seqRef.index });
      if (cleanup) return cleanup;
    }
  }

  const prose = el("div", { class: "prose" });
  prose.append(...body.childNodes);
  bindAnchors(prose, scroller);
  const toc = buildToc(prose, scroller);

  host.replaceChildren(el("div", { class: `article-page${toc ? " has-toc" : ""}` }, [
    el("article", { class: "article" }, [
      el("h1", { class: "doc-title", title: path }, [title, contexts[0] ? contextState(contexts[0]) : null]),
      contexts[0] ? contextTabs(contexts[0], path) : null,
      !contexts.length && fields.length ? el("div", { class: "doc-fields" }, [facts(fields)]) : null,
      contexts.length ? null : properties(doc.meta),
      prose,
      pager(path),
    ]),
    toc,
  ]));
  document.title = `${title} · ${S.model.app}`;
}
