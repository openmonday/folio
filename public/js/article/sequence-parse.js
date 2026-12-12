/* Parse a single rendered sequence-page Markdown container (with H1 already
 * removed) into { bodyNodes, checks, estMinutes }.
 *
 * Body prose before `## Check` is left completely untouched so it renders with
 * Unfold's native Markdown styling. Only the interactive check section is parsed
 * into MCQ (GFM checkbox list + explanation) or reveal prompt items. */

const CHECK_HEADING_RE = /^(check|quiz|self-check|practice)$/i;

function cleanHeadingHtml(h) {
  const clone = h.cloneNode(true);
  clone.querySelectorAll(".heading-anchor").forEach((a) => a.remove());
  return clone.innerHTML.trim();
}

function cleanHeadingText(h) {
  const clone = h.cloneNode(true);
  clone.querySelectorAll(".heading-anchor").forEach((a) => a.remove());
  return clone.textContent.trim();
}

function isPlainQuote(node) {
  return node?.nodeType === 1 && node.tagName === "BLOCKQUOTE" && !node.classList.contains("callout");
}

function unwrapNodes(nodes) {
  const frag = document.createDocumentFragment();
  for (const n of nodes) {
    if (isPlainQuote(n)) {
      while (n.firstChild) frag.append(n.firstChild);
    } else {
      frag.append(n);
    }
  }
  return frag;
}

function parseCheckNodes(nodes, questionTag) {
  const groups = [];
  let current = null;
  for (const node of nodes) {
    if (node.nodeType === 1 && node.tagName === questionTag) {
      current = { qHtml: cleanHeadingHtml(node), rest: [] };
      groups.push(current);
    } else if (current) {
      current.rest.push(node);
    }
  }

  return groups.map((g) => {
    const listIdx = g.rest.findIndex(
      (n) => n.nodeType === 1 && n.tagName === "UL" && n.querySelector('input[type="checkbox"]'),
    );
    if (listIdx !== -1) {
      const ul = g.rest[listIdx];
      const options = [];
      let answer = -1;
      [...ul.querySelectorAll(":scope > li")].forEach((li, oi) => {
        const cb = li.querySelector('input[type="checkbox"]');
        if (cb?.checked) answer = oi;
        const clone = li.cloneNode(true);
        clone.querySelector('input[type="checkbox"]')?.remove();
        options.push(clone.innerHTML.trim());
      });
      const explanationNodes = g.rest.filter((_, i) => i !== listIdx);
      return {
        type: "mcq",
        qHtml: g.qHtml,
        options,
        answer,
        whyNodes: unwrapNodes(explanationNodes),
      };
    }
    return {
      type: "reveal",
      qHtml: g.qHtml,
      answerNodes: unwrapNodes(g.rest),
    };
  });
}

/** Parse one rendered sequence page (with H1 already removed). */
export function parseSequencePage(root) {
  const nodes = [...root.childNodes].filter(
    (n) => n.nodeType === 1 || (n.nodeType === 3 && n.textContent.trim()),
  );

  const checkStart = nodes.findIndex(
    (n) => n.nodeType === 1 && (n.tagName === "H2" || n.tagName === "H3") && CHECK_HEADING_RE.test(cleanHeadingText(n)),
  );
  const bodyNodes = checkStart === -1 ? nodes : nodes.slice(0, checkStart);
  const checkNodes = checkStart === -1 ? [] : nodes.slice(checkStart + 1);
  const questionTag = checkStart !== -1 && nodes[checkStart].tagName === "H2" ? "H3" : "H4";

  const charCount = bodyNodes.reduce((sum, n) => sum + (n.textContent || "").trim().length, 0);
  const estMinutes = Math.max(1, Math.ceil(charCount / 300));
  const checkId = checkStart !== -1 ? (nodes[checkStart].id || "check") : null;

  return {
    bodyNodes,
    checks: parseCheckNodes(checkNodes, questionTag),
    checkId,
    estMinutes,
  };
}
