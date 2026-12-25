# Live Room background audio

## Behavior and scope

The previous native room kept the screen awake and started LiveKit's audio session, but did not configure iOS background audio or an Android foreground service. Keeping a screen awake does not keep a locked app eligible for background playback. The exact interruption on the reporting device has not been reproduced.

The room keeps the screen on while Emmaus is open. Android starts a `mediaPlayback` foreground service while a room is open, and adds the `microphone` type while the person's microphone is on. It shows an ongoing, low-importance notification where notification settings permit it. Android 13+ can show the service in the active-apps manager even when notification permission is denied. The notification says "Your microphone is on" when it is. The service owns no audio tracks. LiveKit continues to own playback and audio focus. Leaving the room stops the service and audio session. Android may still interrupt playback for calls, lost audio focus, battery restrictions or process termination.

iOS requests the `audio` background mode through Expo's `infoPlist`. LiveKit's `registerGlobals()` manages the audio session from the audio engine lifecycle. No VoIP background mode is requested. Actual lock-screen behavior, audio routes and interruptions need testing on an iPhone.

A microphone that is on stays on when the phone locks or another app opens, so a speaker is not cut off. Cameras stop, and returning does not reactivate them. LiveKit may reconnect its existing room after a network interruption. A final disconnect requires the user to return and join again.

Web keeps the room and audio renderer mounted while hidden. On returning to a visible page, it asks LiveKit to resume previously permitted playback and offers a tap if the attempt fails. Media Session metadata is provided where supported. Browser autoplay rules, page freezing, iOS WebKit behavior and operating-system suspension can still interrupt WebRTC. An installed PWA has the same browser constraints. Use the native app when reliable locked-screen listening is needed.

## Build and test

Native changes require a new development or store build. Expo Go cannot load the Android module or apply the iOS background mode. From the repository root, install dependencies with `pnpm install`.

1. On Android, configure the Android SDK and JDK 21 for Gradle, with JDK 17 also available to Gradle's toolchain resolver. Connect and authorize a physical device, then run `pnpm --filter @emmaus/mobile exec expo run:android --device`. For an EAS preview build, run `pnpm --filter @emmaus/mobile exec eas build --platform android --profile preview` if EAS CLI is installed and the project is configured.
2. On macOS, install Xcode and CocoaPods, select the signing team and connect an iPhone. Run `pnpm --filter @emmaus/mobile exec expo run:ios --device`. Alternatively use an authorized EAS iOS build with `eas build --platform ios --profile preview` from `apps/mobile`.
3. Join a study as a listener while a host speaks. Verify audio on entry, then lock the screen for several minutes and switch to another app. Check the Android notification, iOS audio route and headset controls. Return to Emmaus and confirm the room remains connected when the OS permits it.
4. Turn the microphone on, lock the phone, and verify others still hear it and the notification says it is on. Turn it off and verify the OS recording indicator goes away. Repeat with a guest, Bluetooth headset, incoming call and network loss. After a final disconnect, explicitly rejoin.
5. Leave the room. Verify playback and the Android service notification stop. Repeat on Android 13–15+ and supported iOS versions, with notification permission denied and battery saver enabled. Test Chrome, Safari and installed PWA separately and record interruptions.

## References

- [LiveKit React Native background processing](https://github.com/livekit/client-sdk-react-native#background-processing)
- [Android audio focus](https://developer.android.com/media/optimize/audio-focus)
- [Apple audio session categories](https://developer.apple.com/documentation/avfaudio/avaudiosession/category-swift.struct/playandrecord)
- [Chrome page lifecycle](https://developer.chrome.com/docs/web-platform/page-lifecycle-api)
- [Media Session API](https://developer.mozilla.org/en-US/docs/Web/API/Media_Session_API)
