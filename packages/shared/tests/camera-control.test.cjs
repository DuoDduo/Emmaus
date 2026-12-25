const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { createRequire } = require("node:module");
const root = path.resolve(__dirname, "../../..");
const webRequire = createRequire(path.join(root, "apps/web/package.json"));
const ts = require("typescript");

function mountCameraControl() {
  const source = fs.readFileSync(
    path.join(root, "apps/web/src/features/room/components/camera-control.tsx"),
    "utf8",
  );
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const calls = [];
  const state = [];
  const participant = {
    isCameraEnabled: false,
    async setCameraEnabled(enabled) {
      calls.push(enabled);
      this.isCameraEnabled = enabled;
    },
  };
  const room = {
    localParticipant: participant,
  };
  let cleanup;
  let index = 0;
  const mocks = {
    react: {
      useState(value) {
        const i = index++;
        state[i] = value;
        return [
          value,
          (next) => {
            state[i] = next;
          },
        ];
      },
      useRef(value) {
        return { current: value };
      },
      useEffect(effect) {
        cleanup = effect();
      },
    },
    "@livekit/components-react": {
      useRoomContext: () => room,
      useLocalParticipant: () => ({ isCameraEnabled: false }),
      useLocalParticipantPermissions: () => ({ canPublish: true }),
    },
    "lucide-react": { Video() {}, VideoOff() {} },
  };
  const mod = { exports: {} };
  new Function("require", "module", "exports", js)(
    (name) => mocks[name] ?? webRequire(name),
    mod,
    mod.exports,
  );
  const tree = mod.exports.CameraControl();
  return { tree, calls, participant, state, cleanup };
}

test("camera starts only after a press and stops on leaving the room", async () => {
  const { tree, calls, cleanup } = mountCameraControl();
  assert.deepEqual(calls, []);
  tree.props.children[0].props.children[0].props.onClick();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, [true]);
  cleanup();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, [true, false]);
});

test("camera permission denial is reported", async () => {
  const { tree, participant, state, cleanup } = mountCameraControl();
  participant.setCameraEnabled = async () => {
    throw Object.assign(new Error(), { name: "NotAllowedError" });
  };
  tree.props.children[0].props.children[0].props.onClick();
  await new Promise((resolve) => setImmediate(resolve));
  assert.match(state[1], /denied/);
  cleanup();
});
