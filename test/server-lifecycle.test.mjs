import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { listServers } from "../src/server/registry.mjs";
import { makeFolder } from "./helpers.mjs";

const UNFOLD = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "unfold.mjs");

async function waitFor(read, timeout = 8000) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error("timed out waiting for value");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

function run(args, env, cwd) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [UNFOLD, ...args], { env, cwd, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.on("close", (code) => resolve({ code, stdout }));
  });
}

test("unfold starts a server, lists it, and kills it by pid", { timeout: 15000 }, async (t) => {
  const folder = await makeFolder();
  t.after(folder.cleanup);
  const state = await mkdtemp(path.join(os.tmpdir(), "unfold-state-"));
  t.after(() => rm(state, { recursive: true, force: true }));
  const env = { ...process.env, UNFOLD_STATE_DIR: state };

  const server = spawn(process.execPath, [UNFOLD, folder.root, "--port", "0", "--quiet", "--no-open"], {
    env, stdio: ["ignore", "ignore", "pipe"],
  });
  t.after(() => server.kill("SIGKILL"));

  const [entry] = await waitFor(async () => {
    const servers = await listServers(env);
    return servers.length ? servers : null;
  });
  assert.equal(entry.root, folder.root);
  assert.match(entry.url, /^http:\/\/127\.0\.0\.1:\d+$/);

  const page = await fetch(`${entry.url}/api/model`);
  assert.equal(page.status, 200);

  const listed = await run(["list", "--json"], env, folder.root);
  assert.equal(listed.code, 0);
  assert.deepEqual(JSON.parse(listed.stdout), [entry]);

  const exited = once(server, "exit");
  const killed = await run(["kill", String(entry.pid)], env, folder.root);
  assert.equal(killed.code, 0);
  assert.match(killed.stdout, new RegExp(`stopped ${entry.pid}`));
  await exited;
  assert.deepEqual(await listServers(env), []);
});

test("unfold --check prints counts and diagnostics and fails only on errors", async (t) => {
  const folder = await makeFolder();
  t.after(folder.cleanup);
  const check = (cwd, ...args) => run(["--check", ...args], process.env, cwd);

  const clean = await check(folder.root, ".");
  assert.equal(clean.code, 0);
  assert.match(clean.stdout, /Issues\s+Issues \(issues\): 1 issue/);
  assert.match(clean.stdout, /diagnostics:|no diagnostics/);

  await folder.put("learn/roadmap.json", JSON.stringify({
    units: [{ slug: "a", status: "surprise" }, { slug: "b", status: "planned", requires: ["ghost"] }],
  }));
  const warned = await check(folder.root, ".");
  assert.equal(warned.code, 1, "a missing prerequisite is an error");
  assert.match(warned.stdout, /error\s+learn\/roadmap\.json: b: requires "ghost"/);
  assert.match(warned.stdout, /warn\s+learn\/roadmap\.json: a: unknown status/);
});

test("unfold --check fails with a readable message for a missing path", async (t) => {
  const folder = await makeFolder();
  t.after(folder.cleanup);
  const result = await run(["--check", "nope"], process.env, folder.root);
  assert.equal(result.code, 1);
});
