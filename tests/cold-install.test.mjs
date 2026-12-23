import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));

// A git install runs a second, full npm install when any of these scripts exist.
const INSTALL_TRIGGERS = ["preinstall", "install", "postinstall", "build", "prepack", "prepare"];

test("a git install needs no nested install and no registry dependencies", () => {
  assert.deepEqual(INSTALL_TRIGGERS.filter((name) => name in pkg.scripts), []);
  assert.deepEqual(Object.keys(pkg.dependencies ?? {}), []);
});

test("the committed server starts and lists tools without node_modules", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "dropify-mcp-cold-"));
  cpSync(path.join(root, "dist"), path.join(dir, "dist"), { recursive: true });
  cpSync(path.join(root, "package.json"), path.join(dir, "package.json"));
  const child = spawn(process.execPath, [path.join(dir, pkg.bin["dropify-mcp"])], { cwd: dir });
  const closed = new Promise((resolve) => child.once("close", resolve));
  try {
    const tools = await new Promise((resolve, reject) => {
      let out = "";
      let err = "";
      const send = (message) => child.stdin.write(JSON.stringify(message) + "\n");
      child.stderr.on("data", (chunk) => (err += chunk));
      child.on("exit", (code) => reject(new Error(`server exited ${code}: ${err}`)));
      child.stdout.on("data", (chunk) => {
        out += chunk;
        const lines = out.split("\n");
        out = lines.pop();
        for (const line of lines) {
          const message = JSON.parse(line);
          if (message.id === 1) send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
          if (message.id === 2) resolve(message.result.tools);
        }
      });
      send({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } },
      });
    });
    assert.equal(tools.length, 10);
  } finally {
    child.kill();
    await closed;
    rmSync(dir, { recursive: true, force: true });
  }
});
