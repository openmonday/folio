# unfold

*See the structure in your files.*

Unfold is a live, read-only viewer for local folders. Point it at a folder to
browse its Markdown files and see the relationships between them. Unfold turns
plans into dependency graphs, issues into boards, and linked documents into
reading sequences.

Edit the files in any editor and the page follows. Unfold never writes back.

No dependencies, no build step: Node 18+ and plain HTML, CSS, and JavaScript.
Markdown is rendered with vendored marked, highlighted with a vendored
highlight.js build, and LaTeX math is rendered with vendored KaTeX, which loads
only when a document contains math. Everything stays local.

```bash
npm start        # serve the current folder at http://127.0.0.1:7777
npm run check    # scan once, print diagnostics, exit 1 on errors
npm test         # run the test suite
./scripts/setup-cli.sh  # link, verify, and install the `unfold` command
```

**Upgrading from Folio?** Run `./scripts/setup-cli.sh` to link `unfold`. If you
set `FOLIO_STATE_DIR`, use `UNFOLD_STATE_DIR` instead. Existing `.folio.json`
files still work until you add `.unfold.json`. Saved preferences and review
marks carry over in the same browser at the same address and port.

## Open something

```bash
unfold                                  # current folder
unfold ~/notes                          # any folder of Markdown
unfold ~/work/project/.ir               # any folder; structure is detected from its contents
unfold ~/notes/guides/install.md        # open this document; its folder is the tree root
unfold open list                        # a folder literally named "list"
unfold -- list                          # same, using the option terminator
```

The first word is a command. `open` is the default, so a bare path does not need
it. A command name always wins over a folder with the same name; use
`unfold open <path>` or put `--` before the path to open the folder itself.

Unfold never looks at a folder's name to decide what it is. A folder named
`.context`, `.ir`, `.lessons`, or `work/tickets` gets the same treatment: its
contents decide which views appear. Unfold does not search parent folders or
special child folders.

When you open a Markdown file, the browser opens on that document. Pass
`--no-open` to keep the browser closed, or `--open` to open it for a folder.
`--check` scans the same target without starting a server.

## What it recognizes

Each lens looks at file contents and adds views only when it finds matching
material. A folder with none of these still works as a plain Markdown library.

| Lens | Recognized by | View |
| --- | --- | --- |
| **Plans** | a JSON file with a `units` (or `lessons`, `nodes`, `tasks`) list of objects with a `slug` | a dependency graph with a list, and a schedule when units have dates |
| **Issues** | a folder whose `spec.md` has a `Status:` or `Blocked by:` line | a blocker graph and list of the issues in the folder |
| **Modules** | a folder with an `interface.md` (not an issue folder) | a module map with cards and a graph |

Pinned files are surfaced on the overview when they sit near the root: a
glossary (`GLOSSARY.md`, `TERMS.md`, or `CONTEXT.md`), `README.md`, an agent
guide (`AGENTS.md` or `CLAUDE.md`), and `learner.md`.

### Plans

A plan is any JSON file with a unit list. The viewer reads field names
tolerantly and ignores unknown fields; strict validation belongs to whatever
writes the file.

```json
{
  "title": "Python basics",
  "goal": "Write small programs",
  "units": [
    { "slug": "intro", "title": "Hello", "status": "done" },
    { "slug": "loops", "title": "Loops", "status": "planned", "requires": ["intro"] }
  ]
}
```

- `slug` identifies a unit (`id` also works). Duplicate slugs are errors.
- Prerequisites come from `requires`, `dependsOn`, `blockedBy`, or `after`.
  Naming a unit that is not in the same plan is an error, and so is a cycle.
- A unit with a Markdown note named after its slug (`loops.md`) links to it.
  When several notes share the name, the one under the unit's `module` or the
  plan's folder wins.
- A `reviews.json` next to the plan adds spaced-review state; the overview lists
  what is due.

### Issues

An issue is a folder with a `spec.md` that starts with a title and two header
lines:

```markdown
# Migrate session reads

Status: pending
Blocked by: session-store-expand, session-api-migrate
```

`Blocked by:` takes comma-separated slugs of issues in the same folder, or
`None`. Every other Markdown file beside the spec (`research.md`, `interface.md`,
anything a skill adds) is shown as a companion document.

Statuses: `pending`, `in-progress` (shown as active), `done`, and `dropped`. A
pending issue is **Ready** when every blocker is `done`; otherwise it is
**Waiting**. A `dropped` blocker never satisfies a dependency. Checkboxes under a
`## Verification` heading show progress.

### Modules

A module folder holds an `interface.md` with front matter:

```markdown
---
files:
  - src/payments/
since: abc123f
inputs:
  - map/ledger
outputs:
  - map/reports
---

# Payments

## Role

Charges cards and records the result.

## Interface

- `charge(order)` returns a receipt.
```

`inputs` and `outputs` are matched by path suffix, so `map/ledger` and
`.ir/map/ledger` find the same module. Both ends of an edge are merged. An
optional `rules.md` beside it lists `## Rules` and `## Breaches`; a non-empty
Breaches section marks the module as in breach.

## Diagnostics

Problems appear as diagnostics, never as a blank page. Each has a severity:

- **error**: a broken dependency, a duplicate slug, a cycle, or an issue
  without a valid Status or Blocked by line. `unfold --check` exits 1.
- **warn**: a missing note for a done unit, an unknown status, a module with no
  files or `since` commit, or a reference that matches no module.

A lens that throws becomes a warning and the other views still render.

## Live updates

Changes to any file under the folder are pushed to the open page over
server-sent events. A change to a document, a plan, or an issue refreshes the
view in place. When an issue or unit changes to done while the page is open,
Unfold flashes and announces it.

## The page

- **Overview** shows pinned files, recent documents, progress for each view, and
  the ready and due items. If no views match, it shows the folder name, Markdown
  count, and a browsable list of all documents, most recently modified first.
- **Files** (rail, toggle with `B`) is the Markdown tree. Folders with no
  documents are not shown.
- **Views** are the tabs along the top, one group per lens. Presentations
  (graph, list, schedule, cards) switch in the view header and are remembered
  per view. Opening an item goes straight to its primary document. Use the info
  button to inspect dependencies and metadata. Items without a document open
  those details directly. In a document, the view name takes you back to the
  collection, and **Details** shows the item in that view.
- **Search** opens with `/` or `⌘K` (`Ctrl+K`), and jumps to any view, node, or
  document.
- `Esc` closes the detail panel. The round button at the top right cycles
  auto, light, and dark; auto follows the operating system.

Markdown renders with syntax highlighting. Relative links become in-page links,
and local images, PDFs, and media load through a path-confined asset route. The
URL names what is on screen (for example `#/doc/guides/install.md` or
`#/plans/python/loops?v=list`), so any view can be bookmarked.

LaTeX math works in every document: use `$...$` or `\(...\)` for inline math and
`$$...$$` or `\[...\]` on their own lines for display math. Formulas inside code
spans and fenced blocks stay literal.

## Running servers

Every server registers itself while it listens and removes the entry on exit.
`unfold list` prints the PID, port, and URL of each running server, and
`unfold kill` stops servers by PID:

```bash
unfold list                             # human-readable table
unfold list --json                      # machine-readable server list
unfold kill 48213                       # stop one server with SIGTERM
unfold kill 48213 48214                 # stop several
unfold kill --all                       # stop every running unfold server
unfold kill --force 48213               # SIGKILL instead of SIGTERM
```

Registry files live under `$UNFOLD_STATE_DIR` if set, otherwise
`$XDG_STATE_HOME/unfold/servers`, otherwise `~/.local/state/unfold/servers`. Only
servers started by the current user are visible.

The default port is 7777; if it is busy, Unfold tries the next eight. Use
`--port <n>` to choose one, and `--port 0` for any free port.

## Safety

- The viewer is read-only. Every HTTP route refuses writes with `405`.
- Reads are confined to the folder you opened, symlinks included. Documents
  and assets outside it are not served.
- Assets are limited to an allowlist of image, media, and document types.
- Dot-folders are read, because tools keep their state there. Well-known noise
  (`node_modules`, `dist`, `.git`, and similar) is skipped, and so is any
  nested git checkout, which is somebody else's project.
- The server binds to `127.0.0.1` and has no authentication. Do not expose it
  with `--host 0.0.0.0` on an untrusted network.

Third-party notices: marked is MIT-licensed; highlight.js is BSD-3-Clause (see
`public/highlight.LICENSE.txt`); KaTeX is MIT-licensed (see
`public/katex.LICENSE.txt`).

## Layout

```text
.
├── src/
│   ├── unfold.mjs          CLI entry and command dispatch
│   ├── brand.mjs           the product name, state directory, and env var
│   ├── serve.mjs           HTTP startup, watcher, and server lifecycle
│   ├── cli/                argument parsing, help, open, list/kill, target resolution
│   ├── core/               walk, read, workspace scan, Markdown and front matter helpers
│   ├── engine/             runs lens files: picks fields, builds graphs, checks them
│   └── server/             HTTP routes, SSE events, static files, registry, reports
├── public/
│   ├── shell.html          the page
│   ├── app.js              browser entry and wiring
│   ├── js/                 state, router, live updates, theme, API client
│   │   ├── views/          overview, lens views and presentations, detail panel
│   │   ├── article/        Markdown rendering, math, table of contents
│   │   ├── ui/             top bar, file rail, palette, shortcuts, components
│   │   └── graph/          dependency layout shared by plans, issues, and modules
│   ├── styles/             stylesheets loaded by the shell
│   └── marked, highlight, katex   vendored libraries
├── lenses/                 plans.json, issues.json, modules.json: what each layout looks like
├── scripts/setup-cli.sh    link and verify the global `unfold` command
├── tools/shot.mjs          headless screenshot helper (Chromium over CDP)
├── docs/
│   ├── API.md              commands, file formats, HTTP API, and hash routes
│   └── DESIGN-BRIEF.md     the original design brief (historical)
└── test/                   node:test suite and shared fixtures
```

Lenses are data, not code. Each file in `lenses/` says which files are items,
how items group into views, and where each field (title, status, dependencies)
comes from; `src/engine/` runs them. When a folder layout changes, edit its lens
file. A served folder can add or replace lenses with a `.unfold.json` at its
root (`{ "lenses": [...], "disable": ["modules"] }`); it is JSON only, so
opening a folder never runs its code. The page offers the presentations a lens
lists (graph, board, list, outline, table, cards, schedule); `#/_/components`
shows every one.

See [`docs/API.md`](docs/API.md) for the command reference, the file formats the
lenses read, the read-only HTTP API, and the hash routes.
