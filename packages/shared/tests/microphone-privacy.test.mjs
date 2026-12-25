import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const source = readFileSync(new URL("../src/microphone-privacy.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const moduleExports = {};
new Function("exports", compiled)(moduleExports);
const { MicrophonePrivacy } = moduleExports;

function fixture() {
  const calls = [];
  const port = {
    allowed: true,
    canActivate() {
      return this.allowed;
    },
    async setEnabled(enabled) {
      calls.push(enabled);
    },
  };
  return { calls, port, privacy: new MicrophonePrivacy(port) };
}

test("construction, permission grants and navigation do not activate a microphone", async () => {
  const { calls, port, privacy } = fixture();
  port.allowed = false;
  await privacy.activateFromUser();
  port.allowed = true;
  assert.deepEqual(calls, []);
  await privacy.activateFromUser();
  assert.deepEqual(calls, [true]);
});

test("losing permission, disconnecting and remounting only silence", async () => {
  const { calls, port, privacy } = fixture();
  await privacy.activateFromUser();
  await privacy.silence();
  port.allowed = false;
  await privacy.silence();
  port.allowed = true;
  const remounted = new MicrophonePrivacy(port);
  await remounted.silence();
  assert.deepEqual(calls, [true, false, false, false]);
});

test("a pending activation is silenced if the room changes before publication completes", async () => {
  const calls = [];
  let finish;
  const privacy = new MicrophonePrivacy({
    canActivate: () => true,
    setEnabled(enabled) {
      calls.push(enabled);
      return enabled
        ? new Promise((resolve) => {
            finish = resolve;
          })
        : Promise.resolve();
    },
  });
  const activation = privacy.activateFromUser();
  await privacy.silence();
  finish();
  await activation;
  assert.deepEqual(calls, [true, false, false]);
});

test("failed publication is cleaned up and reported", async () => {
  const calls = [];
  const privacy = new MicrophonePrivacy({
    canActivate: () => true,
    async setEnabled(enabled) {
      calls.push(enabled);
      if (enabled) throw new Error("denied");
    },
  });
  await assert.rejects(privacy.activateFromUser(), /denied/);
  assert.deepEqual(calls, [true, false]);
});

test("permission loss during activation shuts down the track", async () => {
  let allowed = true;
  const calls = [];
  const privacy = new MicrophonePrivacy({
    canActivate: () => allowed,
    async setEnabled(enabled) {
      calls.push(enabled);
      if (enabled) allowed = false;
    },
  });
  await privacy.activateFromUser();
  assert.deepEqual(calls, [true, false]);
});

test("a speaker is not cut off by another tab, a locked phone or a network drop", () => {
  for (const file of [
    "../../../apps/web/src/features/room/components/microphone-control.tsx",
    "../../../apps/mobile/src/features/room/microphone.ts",
  ]) {
    const text = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(text, /visibilitychange|AppState|RoomEvent\.(Signal)?Reconnecting/, file);
    assert.match(text, /RoomEvent\.Disconnected, stop/, file);
  }
  const room = readFileSync(
    new URL("../../../apps/mobile/src/features/room/room.tsx", import.meta.url),
    "utf8",
  );
  assert.match(room, /useKeepAwake\(\);/);
});
