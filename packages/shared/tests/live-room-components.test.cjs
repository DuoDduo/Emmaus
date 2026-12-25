const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { createRequire } = require("node:module");
const root = path.resolve(__dirname, "../../..");
const webRequire = createRequire(path.join(root, "apps/web/package.json"));
const ts = require("typescript");
const React = webRequire("react");
const { renderToStaticMarkup } = webRequire("react-dom/server");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("room stage keeps scripture and essential controls in separate containers", () => {
  const source = read("apps/web/src/features/room/components/room-stage.tsx");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const stubs = {
    "@livekit/components-react": {
      ControlBar: () => React.createElement("button", null, "Leave"),
      useTracks: () => [],
      TrackLoop: () => null,
      ParticipantAudioTile: () => null,
    },
    "livekit-client": { Track: { Source: { Microphone: "microphone" } } },
    "./conference": { Conference: () => React.createElement("div", null, "Video") },
    "./camera-control": {
      CameraControl: () => React.createElement("button", null, "Camera off"),
    },
    "./microphone-control": {
      MicrophoneControl: () => React.createElement("button", null, "Mic off"),
    },
    "./speaker-volume": { RoomVoiceAudio: () => null },
  };
  const mod = { exports: {} };
  new Function("require", "module", "exports", js)(
    (name) => stubs[name] ?? webRequire(name),
    mod,
    mod.exports,
  );
  for (const kind of ["study", "voice", "livestream"]) {
    const html = renderToStaticMarkup(
      React.createElement(
        mod.exports.RoomStage,
        { kind },
        React.createElement("section", null, "Scripture"),
      ),
    );
    assert.match(
      html,
      /emmaus-presentation[\s\S]*Scripture[\s\S]*<\/div><div class="emmaus-room-controls">/,
    );
    assert.match(html, /emmaus-room-controls[\s\S]*Mic off[\s\S]*Leave/);
  }
});

test("all room entry points disable automatic audio and tab navigation contains no mic activation", () => {
  for (const file of [
    "apps/web/src/features/room/components/room-view.tsx",
    "apps/web/src/features/guests/components/guest-room.tsx",
    "apps/mobile/src/features/room/room.tsx",
  ]) {
    assert.match(read(file), /audio=\{false\}/, file);
    assert.match(read(file), /video=\{false\}/, file);
  }
  for (const file of [
    "apps/web/src/features/room/components/room-sidebar.tsx",
    "apps/web/src/features/room/components/chat-panel.tsx",
    "apps/mobile/src/features/room/room.tsx",
  ])
    assert.doesNotMatch(read(file), /setMicrophoneEnabled|activateFromUser/, file);
});

test("native controls expose microphone and leader management actions", () => {
  const source = read("apps/mobile/src/features/room/stage.tsx");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const icon = () => React.createElement("i");
  const icons = new Proxy({}, { get: () => icon });
  const stubs = {
    "@livekit/react-native": {
      useLocalParticipant: () => ({ localParticipant: { identity: "me" } }),
      useLocalParticipantPermissions: () => ({}),
    },
    "livekit-client": { LocalVideoTrack: class {} },
    "lucide-react-native": icons,
    "react-native": {
      StyleSheet: { create: (styles) => styles },
      View: ({ children }) => React.createElement("div", null, children),
      Text: ({ children }) => React.createElement("span", null, children),
      Pressable: ({ children, accessibilityLabel, disabled }) =>
        React.createElement("button", { "aria-label": accessibilityLabel, disabled }, children),
    },
    "@/lib/theme": { fonts: {}, palette: {} },
    "@/lib/api-client": { errorMessage: String },
    "./api": {
      useHands: () => ({ data: [] }),
      useSetHand: () => ({}),
    },
    "./messages": { mayUse: () => false, useRoomMessages: () => ({ nudge() {} }) },
    "./device-start": { whileStarting: (action) => action() },
    "./microphone": {
      useMicrophone: () => ({ allowed: true, connected: true, isMicrophoneEnabled: false }),
    },
  };
  const mod = { exports: {} };
  new Function("require", "module", "exports", js)(
    (name) => stubs[name] ?? webRequire(name),
    mod,
    mod.exports,
  );
  const props = {
    sessionId: "session",
    hasVideo: false,
    livestream: false,
    expanded: false,
    onExpand() {},
    onLeave() {},
    onProblem() {},
  };
  const member = renderToStaticMarkup(React.createElement(mod.exports.Controls, props));
  const leader = renderToStaticMarkup(
    React.createElement(mod.exports.Controls, { ...props, onManage() {} }),
  );
  assert.match(member, /aria-label="Turn your microphone on"/);
  assert.doesNotMatch(member, /Manage people and microphones/);
  assert.match(leader, /aria-label="Manage people and microphones"/);
  assert.match(leader, />People<\/span>/);
});
