import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { listServers, registerServer, serverFile, stopServer, unregisterServer } from "../src/server/registry.mjs";

function serverEntry(pid, overrides = {}) {
  return {
    pid,
    port: 7777,
    host: "127.0.0.1",
    root: "/tmp/workspace",
    url: "http://127.0.0.1:7777",
    startedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

async function state(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "unfold-servers-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return { UNFOLD_STATE_DIR: dir };
}

test("server entries round-trip, and stale or malformed entries are pruned", async (t) => {
  const env = await state(t);
  const live = serverEntry(process.pid);
  await registerServer(live, env);
  assert.deepEqual(await listServers(env), [live]);

  const stale = serverEntry(2147483647, { startedAt: "2026-01-02T00:00:00.000Z" });
  await writeFile(serverFile(stale.pid, env), `${JSON.stringify(stale)}\n`);
  assert.deepEqual(await listServers(env), [live]);
  await assert.rejects(readFile(serverFile(stale.pid, env)), /ENOENT/);

  const malformed = serverFile(2147483646, env);
  await writeFile(malformed, "{not json");
  assert.deepEqual(await listServers(env), [live]);
  await assert.rejects(readFile(malformed), /ENOENT/);

  await unregisterServer(process.pid, env);
  assert.deepEqual(await listServers(env), []);
});

test("entries whose file name does not match their pid are pruned", async (t) => {
  const env = await state(t);
  await registerServer(serverEntry(process.pid), env);
  const wrong = serverFile(2147483646, env);
  await writeFile(wrong, JSON.stringify(serverEntry(process.pid)));
  assert.deepEqual((await listServers(env)).map((e) => e.pid), [process.pid]);
  await assert.rejects(readFile(wrong), /ENOENT/);
});

test("the state directory honours UNFOLD_STATE_DIR", async (t) => {
  const env = await state(t);
  const file = await registerServer(serverEntry(process.pid), env);
  assert.equal(path.dirname(path.dirname(file)), env.UNFOLD_STATE_DIR);
});

test("stopServer signals a process and removes its registry entry", async (t) => {
  const env = await state(t);
  const { spawn } = await import("node:child_process");
  const { once } = await import("node:events");
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
  t.after(() => child.kill("SIGKILL"));
  await once(child, "spawn");

  await registerServer(serverEntry(child.pid), env);
  const exited = once(child, "exit");
  await stopServer(serverEntry(child.pid), { env });
  const [code, signal] = await exited;
  assert.equal(signal, "SIGTERM", `exit code ${code}`);
  await assert.rejects(readFile(serverFile(child.pid, env)), /ENOENT/);
});
