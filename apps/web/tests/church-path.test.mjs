// Run with `pnpm test:web` (Node reads the TypeScript file by itself from version 22.18).
import assert from "node:assert/strict";
import { test } from "node:test";
import { safeNext } from "../src/lib/church-path.ts";

test("pages of Emmaus are kept, with what follows ? and #", () => {
  for (const path of ["/", "/churches", "/c/grace/schedule?day=2#top", "/invite/session/abc"]) {
    assert.equal(safeNext(path), path);
  }
});

test("nothing that leads to another website is followed after signing in", () => {
  const elsewhere = [
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/.//evil.example",
    "javascript:alert(1)",
    "evil.example",
    "",
    null,
    undefined,
  ];
  for (const next of elsewhere) assert.equal(safeNext(next), "/churches", String(next));
});
