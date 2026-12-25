const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

function load(name, dependencies = {}) {
  const file = path.join(__dirname, "../src", name + ".ts");
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", code)((id) => dependencies[id], mod, mod.exports);
  return mod.exports;
}
const books = load("bible-books");
const nav = load("scripture-navigation", { "./bible-books": books });
const pos = nav.passagePosition;

test("references, aliases, chapters and book boundaries", () => {
  assert.equal(nav.passageReference(pos("1 Cor 13:4-7")), "1 Corinthians 13:4-7");
  assert.equal(pos("John 99"), null);
  assert.equal(pos("John 3:18-16"), null);
  assert.equal(nav.passageReference(nav.adjacentChapter(pos("Luke 24"), 1)), "John 1");
  assert.equal(nav.passageReference(nav.adjacentChapter(pos("John 1"), -1)), "Luke 24");
  assert.equal(nav.adjacentChapter(pos("Genesis 1"), -1), null);
  assert.equal(nav.adjacentChapter(pos("Revelation 22"), 1), null);
});

test("verse and range steps follow available numbers across chapters", async () => {
  const verses = async (_, chapter) => (chapter === 3 ? [1, 2, 4, 5, 6] : [1, 2, 3]);
  assert.equal(
    nav.passageReference(await nav.stepPassage(pos("John 3:2"), "verse", 1, verses)),
    "John 3:4",
  );
  assert.equal(
    nav.passageReference(await nav.stepPassage(pos("John 3:1-2"), "range", 1, verses)),
    "John 3:4-5",
  );
  assert.equal(
    nav.passageReference(await nav.stepPassage(pos("John 3:5-6"), "range", 1, verses)),
    "John 4:1-2",
  );
  assert.equal(
    nav.passageReference(await nav.stepPassage(pos("John 4:1"), "verse", -1, verses)),
    "John 3:6",
  );
  await assert.rejects(nav.stepPassage(pos("John 3:3"), "verse", 1, verses));
});

test("reading preserves provider text and distinguishes explicit verse markers", () => {
  assert.deepEqual(nav.scriptureLines("[16] First [17] Second"), [
    { number: "16", text: "First" },
    { number: "17", text: "Second" },
  ]);
  assert.deepEqual(nav.scriptureLines("Unnumbered text"), [{ text: "Unnumbered text" }]);
});
