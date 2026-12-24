// Run with `pnpm test:web`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { withoutLinkKey } from "../../../packages/shared/src/private-path.ts";

test("the key in an invitation or guest link never reaches the error log", () => {
  assert.equal(withoutLinkKey("/invite/s3cret"), "/invite/[link]");
  assert.equal(withoutLinkKey("/invite/session/s3cret"), "/invite/session/[link]");
  assert.equal(withoutLinkKey("/invite/staff/s3cret/"), "/invite/staff/[link]");
  assert.equal(withoutLinkKey("/guest/s3cret?x=1"), "/guest/[link]");
});

test("other pages are reported as they are", () => {
  for (const path of [
    "/",
    "/c/grace/schedule",
    "/c/grace/admin/sessions/1",
    "/invite",
    "/guests",
  ]) {
    assert.equal(withoutLinkKey(path), path);
  }
});
