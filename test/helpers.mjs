/* Shared temporary-folder fixtures for the node:test suite. */
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const SPEC_MD = `# Demo

Status: pending
Blocked by: None

## Problem Statement

A fixture issue.

## Solution

Build it.

## Verification

- [x] Opening this issue shows the expected spec.
- [ ] Nothing else.
`;

export const INTERFACE_MD = `---
files:
  - src/one.mjs
since: 0123456
inputs:
  - map/two
---

# One

## Role

Does one thing.

## Interface

- \`one()\` returns a value.
`;

export const RULES_MD = `# Rules

## Rules

- Keep it pure.

## Breaches

None
`;

/** A folder with an issue, a module, a pinned glossary, and a plain note. */
export async function makeFolder(prefix = "unfold-test-") {
  const root = await mkdtemp(path.join(os.tmpdir(), prefix));
  const put = async (rel, text) => {
    const file = path.join(root, rel);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
  };
  await put("issues/demo/spec.md", SPEC_MD);
  await put("issues/demo/research.md", "# Findings\n\nSome notes.\n");
  await put("map/one/interface.md", INTERFACE_MD);
  await put("map/one/rules.md", RULES_MD);
  await put("map/two/interface.md", "# Two\n\n## Role\n\nThe second module.\n");
  await put("GLOSSARY.md", "# Glossary\n\n## Workspace\n\nThe folder.\n");
  await put("notes/today.md", "# Today\n");
  return {
    root,
    put,
    cleanup: () => rm(root, { recursive: true, force: true }),
  };
}

/** A plan file: JSON with a list of units and optional extras. */
export function plan(units, extra = {}) {
  return JSON.stringify({ title: "Plan", goal: "Learn it", units, ...extra }, null, 2);
}

export const unit = (slug, status = "planned", requires = [], more = {}) => ({
  slug, title: slug, objective: `Learn ${slug}`, requires, status, ...more,
});
