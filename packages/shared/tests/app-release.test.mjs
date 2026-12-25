import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const ts = createRequire(import.meta.url)("typescript");
const source = readFileSync(new URL("../src/app-release.ts", import.meta.url), "utf8");
const release = {};
new Function(
  "exports",
  ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
)(release);
const { isNewerVersion, readAppRelease } = release;

test("only a later version counts as an update", () => {
  assert.equal(isNewerVersion("0.2.0", "0.1.0"), true);
  assert.equal(isNewerVersion("0.10.0", "0.9.0"), true);
  assert.equal(isNewerVersion("1.0.0", "0.9.9"), true);
  assert.equal(isNewerVersion("0.2.0", "0.2.0"), false);
  assert.equal(isNewerVersion("0.1.9", "0.2.0"), false);
  assert.equal(isNewerVersion("newest", "0.2.0"), false);
});

test("a release note that is not understood is ignored", () => {
  for (const bad of [null, "0.3.0", {}, { version: 3 }, { version: "0.3" }])
    assert.equal(readAppRelease(bad), null);
  assert.deepEqual(readAppRelease({ version: "0.3.0" }), { version: "0.3.0", notes: [] });
  const long = readAppRelease({ version: "0.3.0", notes: [1, " ", "a".repeat(999), "b"] });
  assert.deepEqual(
    long.notes.map((note) => note.length),
    [200, 1],
  );
});

test("the app's own release note can be read by the app", () => {
  const file = new URL("../../../apps/mobile/release.json", import.meta.url);
  const own = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(readAppRelease(own), own);
});
