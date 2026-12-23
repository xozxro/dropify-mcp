import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(path.join(root, file), "utf8");
const json = (file) => JSON.parse(read(file));

const pkg = json("package.json");
const server = json("server.json");

test("every file that carries a version carries the package's", () => {
  assert.equal(json("manifest.json").version, pkg.version);
  assert.equal(json("gemini-extension.json").version, pkg.version);
  assert.equal(json("package-lock.json").version, pkg.version);
  assert.equal(server.version, pkg.version);
});

test("the registry entry lists the npm package it was published from", () => {
  assert.equal(pkg.mcpName, server.name);
  const npm = server.packages.find((entry) => entry.registryType === "npm");
  assert.ok(npm, "server.json has an npm package");
  assert.equal(npm.identifier, pkg.name);
  assert.equal(npm.version, pkg.version);
});

test("the bundle in the registry entry is this version's", () => {
  const bundle = server.packages.find((entry) => entry.registryType === "mcpb");
  assert.ok(bundle.identifier.includes(`/v${pkg.version}/dropify-mcp-${pkg.version}.mcpb`));
});

test("install lines run the npm package", () => {
  for (const file of ["README.md", "llms-install.md", "LISTINGS.md", "gemini-extension.json"]) {
    assert.ok(!read(file).includes("github:xozxro/dropify-mcp"), `${file} still installs from git`);
  }
  assert.deepEqual(json("gemini-extension.json").mcpServers.dropify.args, ["-y", pkg.name]);
});
