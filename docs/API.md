# unfold usage and API

A live, read-only lens over a folder of Markdown. Unfold detects plans, issues,
and module maps from what the files contain, and shows them next to the
Markdown tree. Edit the files in any editor; the page follows.

No dependencies, no build step. Node 18+. For the source layout, see the
[README](../README.md#layout).

## Commands

```text
unfold [open] [path] [options]
unfold list [--json]
unfold kill (--all | <pid>...) [--force]
unfold help [command]
```

`open` is the default command, so `unfold notes` and `unfold open notes` are the
same. The first positional token is a command only when it is not escaped by
`--`. A folder literally named `list` therefore opens with `unfold open list` or
`unfold -- list`; `unfold list` always lists servers.

Conventions:

- Commands are lowercase verbs: `open`, `list`, `kill`, `help`.
- Options use kebab-case long names: `--port`, `--no-open`, `--json`.
- Boolean options never take a value; `--no-<option>` negates them.
- Value options accept `--name value` or `--name=value`.
- `--` ends option parsing; `-h` / `--help` prints help.
- Options are checked per command. `unfold list --port 8080` is an error.

### Options

| Option | Commands | Meaning |
| --- | --- | --- |
| `--port <n>` | open | Port to listen on. Default `7777`; if busy, the next eight are tried. `0` picks any free port. |
| `--host <addr>` | open | Bind address. Default `127.0.0.1`. |
| `--open` / `--no-open` | open | Open the browser. Default: on for a file, off for a folder. |
| `--quiet` | open | Suppress the startup report. |
| `--check` | open | Scan once, print counts and diagnostics, and exit. |
| `--json` | list | Print the server list as JSON. |
| `--all` | kill | Stop every running unfold server. |
| `--force` | kill | Send SIGKILL instead of SIGTERM. |

### Exit status

- `unfold --check` exits `1` if the scan reports any **error** diagnostic, and
  `0` otherwise. Warnings never fail the check.
- `unfold` exits `1` with a message on stderr for a bad path or option.

## Open a path

```bash
npm link                                # once, makes `unfold` global
unfold                                  # current folder
unfold ~/notes                          # a folder of Markdown
unfold ~/notes/guides/install.md        # open that document
unfold --check ~/notes                  # scan without starting a server
```

| Target | What is served |
| --- | --- |
| a folder | the folder as the root of the tree, with every lens that finds material |
| a Markdown file | its containing folder as the root, opened on that document |
| another file | error |

The name of the folder never selects a view. There is no marker check, no
parent search, and no special child folder.

## File formats

Built-in lenses live as data files in `lenses/*.json` and are executed by the
generic engine in `src/engine/lens.mjs`. A served folder can add or replace
lenses via a `.unfold.json` file at its root (`{ "lenses": [...], "disable": [...] }`).
If `.unfold.json` is missing, Unfold reads the legacy `.folio.json` instead.
Each lens looks for its own material and contributes nothing when it finds none.

### Plans (`lenses/plans.json`)

Any `.json` file (not a known tooling file such as `package.json` or
`tsconfig.json`) whose top level holds a non-empty array under `units`,
`lessons`, `nodes`, or `tasks`, where every item is an object with a `slug` (or
`id`), is a plan.

| Field | Used for |
| --- | --- |
| `title`, `goal` or `outcome`, `doneTest` | plan title and summary |
| `start`, `deadline`, `status` | `YYYY-MM-DD` dates and plan status |
| `slug` / `id` | unit identifier; must be unique within the plan |
| `title`, `objective` / `summary` / `description` | unit title and summary |
| `status` | `planned` / `pending` / `todo`, `in-progress` / `active`, `done`, `skipped`, `dropped`; anything else is `unknown` |
| `requires`, `dependsOn`, `blockedBy`, `after` | prerequisites, as a list of slugs |
| `module` or `group` | groups units in the graph and selects among duplicate notes |
| `day` or `date` | `YYYY-MM-DD`; enables the schedule presentation |
| `kind` or `type` | a short tag |
| `concepts`, `sources` | lists of references shown in the detail panel |

Unknown fields are ignored. A unit's note is a Markdown file named
`<slug>.md`. When several match, the one in the unit's module folder or the
plan's folder wins.

A `reviews.json` beside the plan, with `items: [{ unit, box, due }]`, adds
spaced-review state. Done units with a date get a review due the following day
unless the file says otherwise.

### Issues (`lenses/issues.json`)

A `spec.md` whose header contains a `Status:` or `Blocked by:` line is an issue.
Its parent folder is a collection. The header is read from the first lines of
the file:

```markdown
# Title of the issue

Status: pending
Blocked by: None
```

- `Status:` must appear once: `pending`, `in-progress` (or `active`), `done`,
  or `dropped`. A missing or unknown status is an error.
- `Blocked by:` is `None`, or comma-separated slugs of issues in the same
  folder. A missing line or an invalid slug is an error. A slug that names no
  issue is an error. A cycle is an error.
- `Branch:` and `Base:` headers are shown as metadata.
- Every other Markdown file in the same folder is a companion document, listed
  under the issue.
- `## Open questions` lists open questions; `## Verification` with checkboxes
  shows progress.

Readiness: a `pending` issue is **ready** when all its blockers are `done`, and
**waiting** otherwise. A blocker that is `dropped`, or that does not exist, does
not satisfy a dependency.

### Modules (`lenses/modules.json`)

A folder with an `interface.md` (and no issue `spec.md` header) is a module.
Front matter:

| Field | Meaning |
| --- | --- |
| `files` | paths the module covers |
| `since` | the commit the module description was written against |
| `inputs` | modules this one depends on |
| `outputs` | modules that depend on this one |

Module references are matched by path suffix. An optional `rules.md` beside the
interface holds `## Rules` and `## Breaches`; a non-empty Breaches section
marks the module `breach`. The first `# Heading` is the title, and `## Role`
gives the summary.

### Sequences (`lenses/sequences.json`)

Two or more Markdown files in the same folder whose front matter declares `prev`
or `next` form a reading sequence. References match sibling filenames by stem
(with or without `.md`), symmetric edges are filled automatically, and nodes are
ordered along the chain.

A lens may also declare `view.article` to enable composable document-level
enhancements when opening any document owned by that view:

| Feature | Behaviour |
| --- | --- |
| `stepper` | top progress bar, section stepper pills, reading-time estimate, and `A`/`D` or arrow-key navigation |
| `checks` | parses `## Check` / `## Quiz` / `## Self-Check` / `## Practice` into interactive MCQ and reveal cards |
| `review` | per-section Done / Flag marks and slide-over review drawer with editable follow-up notes (stored client-side in `localStorage`; Unfold never writes to source files) |

### Pinned documents (`src/engine/pins.mjs`)

These files, up to three folders deep, are pinned to the overview: `GLOSSARY.md`
(or `TERMS.md`, `CONTEXT.md`), `README.md`, `AGENTS.md` or `CLAUDE.md`, and
`learner.md`. Matching is by file name only.

### Statuses and states

Lenses share one vocabulary (`src/engine/graph.mjs`). A node's `status` is
normalized; its `state` is what the page shows.

| State | Meaning |
| --- | --- |
| `done` | finished |
| `active` | in progress |
| `ready` | pending, every prerequisite satisfied |
| `waiting` | pending, at least one prerequisite not yet satisfied |
| `skipped` | plans only; satisfies dependencies like `done` |
| `dropped` | will not be done; never satisfies a dependency |
| `ok` / `breach` | modules only |
| `unknown` | a status the viewer does not recognize |

### Diagnostics

Every scan returns `diagnostics: [{ severity, path, message }]`, sorted with
errors first. Severity is `error` or `warn`. Diagnostics never blank the page.

## HTTP API

The server answers only `GET` and `HEAD`. Any other method returns `405`.
Responses carry `X-Content-Type-Options: nosniff`, `Referrer-Policy:
no-referrer`, and a strict Content-Security-Policy.

| Route | Returns |
| --- | --- |
| `GET /api/model` | the page model: `{ ok, app, root, name, tree, docCount, recent, pins, views, docs, diagnostics }` |
| `GET /api/doc?path=<rel>` | `{ path, md, meta, mtime }`; `md` is the body without front matter, `meta` the parsed front matter |
| `GET /api/raw?path=<rel>` | the document's source as `text/markdown` |
| `GET /api/asset?path=<rel>` | an allowlisted asset with its MIME type |
| `GET /api/events` | a `text/event-stream` of `{"type":"ready"}` and `{"type":"change","at":<ms>}` |
| `GET /` and static paths | the page and its assets from `public/` |

Document and asset paths are relative to the opened folder. A path that escapes
it, including through a symlink, returns `404`. A document must end in `.md`
or `.markdown` and be at most 2 MB. Assets are limited to images, PDF, plain
text, JSON, archives, and audio or video, up to 8 MB.

Change events are debounced by 60 ms. The page refetches the model when one
arrives.

## Hash routes

The URL names what is on screen, so any view can be bookmarked (see
`public/js/router.js`):

| Hash | Shows |
| --- | --- |
| `#/` | the overview |
| `#/doc/<path>` | a Markdown document |
| `#/<lens>` | every view of one lens (or the only one) |
| `#/<lens>/<view>` | one view, for example `#/plans/python` |
| `#/<lens>/<view>/<node>` | one view with a node selected, for example `#/issues/issues/demo` |
| `…?v=graph\|list\|schedule\|cards` | the presentation of the view |

Path segments are percent-encoded. An item link opens `node.docs[0].path`
when available, otherwise it links to the selected node in the view. Explicit
node routes always show details, including for items with documents.

## Server registry

Each server writes `<pid>.json` into the registry when it starts listening and
removes it on exit. The directory is `$UNFOLD_STATE_DIR/servers` if set,
otherwise `$XDG_STATE_HOME/unfold/servers`, otherwise
`~/.local/state/unfold/servers`.

```json
{
  "pid": 48213,
  "port": 7777,
  "host": "127.0.0.1",
  "root": "/Users/me/notes",
  "url": "http://127.0.0.1:7777",
  "startedAt": "2026-01-01T00:00:00.000Z"
}
```

`unfold list` and `unfold kill` prune entries whose process is gone or whose file
is malformed. The HTTP server does not depend on the registry.
