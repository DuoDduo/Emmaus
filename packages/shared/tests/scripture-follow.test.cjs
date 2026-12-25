const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

const file = path.join(__dirname, "../src/scripture-follow.ts");
const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const mod = { exports: {} };
new Function("module", "exports", code)(mod, mod.exports);
const { positionAt, offsetFor, createLeaderPosition, createPositionSender } = mod.exports;

const LARGE = { tops: [16, 56, 96, 176], end: 216 };
const PHONE = { tops: [16, 136, 256, 496], end: 616 };

test("the same verse is at the top on a large screen and on a phone", () => {
  const position = positionAt(136, LARGE.tops, LARGE.end);
  assert.deepEqual(position, { line: 2, within: 0.5 });
  assert.equal(offsetFor(position, PHONE.tops, PHONE.end), 376);
});

test("the ends of a passage, and one that has not been laid out yet", () => {
  assert.deepEqual(positionAt(0, LARGE.tops, LARGE.end), { line: 0, within: 0 });
  assert.equal(offsetFor({ line: 0, within: 0 }, LARGE.tops, LARGE.end), 0);
  assert.deepEqual(positionAt(9999, LARGE.tops, LARGE.end), { line: 3, within: 1 });
  assert.equal(offsetFor({ line: 40, within: 0 }, LARGE.tops, LARGE.end), 176);
  assert.deepEqual(positionAt(50, [], 0), { line: 0, within: 0 });
  assert.equal(offsetFor({ line: 3, within: 0.5 }, [], 0), 0);
});

test("a position only counts for its own passage", () => {
  const leader = createLeaderPosition();
  let heard = 0;
  const off = leader.subscribe(() => heard++);
  leader.set("John 3", { line: 4, within: 0 });
  assert.deepEqual(leader.get("John 3"), { line: 4, within: 0 });
  assert.equal(leader.get("John 4"), null);
  off();
  leader.set("John 4", { line: 1, within: 0 });
  assert.equal(heard, 1);
});

test("fast scrolling sends the first and the last place, not every step", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sent = [];
  const sender = createPositionSender(async (p) => void sent.push(p.line), 350);
  for (let line = 1; line <= 60; line++) sender.moved(() => ({ line, within: 0 }));
  assert.deepEqual(sent, [1]);
  t.mock.timers.tick(350);
  assert.deepEqual(sent, [1, 60]);
  t.mock.timers.tick(5000);
  assert.deepEqual(sent, [1, 60]);
});

test("tiny moves and repeats are not sent, and a new passage starts again", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sent = [];
  const sender = createPositionSender(async (p) => void sent.push(p), 350);
  sender.moved(() => ({ line: 0, within: 0.01 }));
  assert.equal(sent.length, 0);
  sender.moved(() => ({ line: 2, within: 0 }));
  sender.moved(() => ({ line: 9, within: 0 }));
  sender.reset();
  t.mock.timers.tick(1000);
  assert.equal(sent.length, 1, "a move still waiting belongs to the old passage");
  sender.moved(() => ({ line: 2, within: 0 }));
  assert.equal(sent.length, 2);
});

test("a place that did not leave the device is sent again", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let online = false;
  let tries = 0;
  const sender = createPositionSender(async () => {
    tries++;
    if (!online) throw new Error("offline");
  }, 350);
  sender.moved(() => ({ line: 5, within: 0 }));
  await new Promise((resolve) => setImmediate(resolve));
  online = true;
  t.mock.timers.tick(350);
  sender.moved(() => ({ line: 5, within: 0 }));
  assert.equal(tries, 2);
});
