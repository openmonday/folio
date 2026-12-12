# AGENTS.md — Unfold Design Philosophy & Engineering Guardrails

Read this before modifying Unfold. Every change should keep Unfold small,
data-driven, read-only, and faithful to its core architecture.

## Core Philosophy

1. **Content over folder names**
   - Unfold never infers structure from a folder's name, never searches parent
     folders, and never special-cases directories like `.context`, `.lessons`,
     or `courses`.
   - Structure is discovered purely from file contents inside the served root.

2. **Strictly read-only**
   - Unfold never writes back to the user's files or folders.
   - Any ephemeral UI state (theme, rail state, self-check answers, review
     marks) lives strictly in browser `localStorage`.

3. **Lenses are data, not code**
   - Built-in lenses live in `lenses/*.json` (`plans.json`, `issues.json`,
     `modules.json`, `sequences.json`) and are executed by one generic engine
     in `src/engine/lens.mjs`.
   - A served folder can add or override lenses via `.unfold.json` (JSON only —
     opening a folder never executes user code).
   - Never hardcode domain-specific scanners or side-channel fields in
     `src/core/workspace.mjs` or `public/app.js`. If a new content shape needs
     a capability the engine lacks, add the smallest **generic** primitive to
     `src/engine/lens.mjs` or `src/engine/pick.mjs`, then configure the layout
     in `lenses/*.json`.

4. **Two orthogonal UI axes — compose, don't fork**
   - **Collection level (`View` + `presentations`)**: Every lens produces the
     same normalized `{ views, docs, diagnostics }` model. Frontend views in
     `public/js/views/` never branch on lens IDs; they render whatever
     presentations (`graph`, `list`, `board`, `schedule`, `outline`, `cards`,
     `table`) a lens declares in `view.presentations` (registered in
     `public/js/views/presentations.js`).
   - **Document level (`Article` + `view.article` features)**:
     `public/js/article/index.js` is the single document renderer. Interactive
     document capabilities (`stepper`, `checks`, `review` in
     `public/js/article/features.js`) mount onto it declaratively when a lens
     lists them in `view.article`. Never duplicate the article shell to build a
     special-case reader.

5. **Zero dependencies, zero build step**
   - Plain Node 18+ ESM on the server (`src/`) and plain ES modules, HTML, and
     CSS in the browser (`public/`).
   - No bundler, no runtime npm dependencies, no external network calls.
   - Style with the design tokens in `public/styles/tokens.css` (warm paper
     light theme, neutral charcoal dark theme, hairlines over heavy chrome).

6. **Fail softly with diagnostics**
   - Malformed files, broken references, or invalid `.unfold.json` entries
     produce `diagnostics` (`error` or `warn`) and never blank the page.

## How to Extend Unfold Properly

- **Adding a new structured content type** (e.g. courses, RFCs, milestones):
  1. First check if it can be expressed purely as a `lenses/<name>.json` file.
  2. If the engine needs a new generic matcher, resolver, or sort order, add it
     to `src/engine/pick.mjs` or `src/engine/lens.mjs` without naming the
     specific domain.
  3. If the UI needs a new collection visualization, add a presentation in
     `public/js/views/` and register it in `public/js/views/presentations.js`.
  4. If documents need a new interactive reading capability, add a composable
     feature in `public/js/article/features.js` and enable it via `view.article`
     in the lens JSON.

## Anti-Patterns (Do Not Do These)

- Do **not** add domain-specific scan passes or top-level model fields in
  `src/core/workspace.mjs` that bypass `lenses/*.json`.
- Do **not** check `view.lens === "..."` in frontend views or article code.
- Do **not** fork `renderArticle` in `public/js/article/index.js` for a
  specific lens.
- Do **not** leave dead fields in `lenses/*.json` or `src/engine/lens.mjs`
  that nothing reads.
- Do **not** add runtime dependencies or a build pipeline.

## Verification

Before finishing any change:

```bash
npm test
```

For frontend JS edits, also run `node --check` on every modified file under
`public/`. Keep `docs/API.md` in sync whenever lens schema or model fields
change.
