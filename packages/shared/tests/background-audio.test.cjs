const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");
const root = path.resolve(__dirname, "../../..");
const webRequire = require("node:module").createRequire(path.join(root, "apps/web/package.json"));

function load(file, mocks, globals = {}) {
  const js = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", ...Object.keys(globals), js)(
    (name) => mocks[name] ?? webRequire(name),
    mod,
    mod.exports,
    ...Object.values(globals),
  );
  return mod.exports;
}

test("native listening survives background and stops on room exit", async () => {
  const calls = [];
  let change, cleanup;
  const audio = load("apps/mobile/src/features/room/room-audio.ts", {
    react: {
      useState: () => [undefined, () => {}],
      useCallback: (fn) => fn,
      useEffect: (effect) => {
        cleanup = effect();
      },
    },
    expo: {
      requireOptionalNativeModule: () => ({
        start: () => {
          calls.push("service start");
          return true;
        },
        stop: () => {
          calls.push("service stop");
          return true;
        },
      }),
    },
    "react-native": {
      Platform: { OS: "android" },
      AppState: {
        addEventListener: (_, fn) => {
          change = fn;
          return { remove() {} };
        },
      },
    },
    "@livekit/react-native": {
      AudioSession: {
        startAudioSession: async () => {
          calls.push("audio start");
        },
        stopAudioSession: async () => {
          calls.push("audio stop");
        },
      },
    },
  });
  audio.useRoomAudio(true);
  await new Promise(setImmediate);
  change("background");
  change("active");
  assert.deepEqual(calls, ["service start", "audio start"]);
  cleanup();
  await new Promise(setImmediate);
  assert.deepEqual(calls, ["service start", "audio start", "service stop", "audio stop"]);
});

test("web visibility changes preserve the room and resume only existing playback", async () => {
  const handlers = new Map();
  const cleanups = [];
  let resumes = 0;
  const document = {
    visibilityState: "hidden",
    addEventListener: (name, fn) => handlers.set(name, fn),
    removeEventListener: (name) => handlers.delete(name),
  };
  const window = { addEventListener() {}, removeEventListener() {} };
  const web = load(
    "apps/web/src/features/room/components/speaker-volume.tsx",
    {
      react: {
        useState: () => [false, () => {}],
        useRef: (v) => ({ current: v }),
        useEffect: (effect) => {
          const cleanup = effect();
          if (cleanup) cleanups.push(cleanup);
        },
      },
      "@livekit/components-react": {
        useAudioPlayback: () => ({ canPlayAudio: true }),
        useRoomContext: () => ({
          state: "connected",
          startAudio: async () => {
            resumes++;
          },
        }),
      },
      "livekit-client": { ConnectionState: { Connected: "connected" } },
      "lucide-react": {},
      "@/components/ui": {},
      "@/lib/cn": {},
    },
    { document, window, navigator: {} },
  );
  web.RoomStartAudio();
  handlers.get("visibilitychange")();
  assert.equal(resumes, 0);
  document.visibilityState = "visible";
  handlers.get("visibilitychange")();
  await new Promise(setImmediate);
  assert.equal(resumes, 1);
  cleanups.forEach((cleanup) => cleanup());
  assert.equal(handlers.size, 0);
});
