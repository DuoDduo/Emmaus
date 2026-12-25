import { isNewerVersion, readAppRelease } from "@emmaus/shared";
import { useQuery } from "@tanstack/react-query";
import Constants from "expo-constants";
import { usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { Linking, Platform } from "react-native";
import { confirm } from "@/components/dialog";

/** Files attached to the newest GitHub release. The address of the app is fixed here and is
 * never taken from the note, so a wrong note cannot send people to another file. */
const LATEST = "https://github.com/DuoDduo/Emmaus/releases/latest/download";

export const installedVersion = Constants.expoConfig?.version ?? "";

/** Only the Android app is handed out as a file. */
export const updatesHere = Platform.OS === "android";

async function latestRelease() {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 15_000);
  try {
    const answer = await fetch(`${LATEST}/release.json`, {
      signal: stop.signal,
      cache: "no-store",
    });
    if (!answer.ok) throw new Error(`Release note: ${answer.status}`);
    const release = readAppRelease(await answer.json());
    if (!release) throw new Error("Release note not understood");
    return release;
  } finally {
    clearTimeout(timer);
  }
}

/** Looks when the app opens, and on coming back to it after half a day. */
export function useAppUpdate() {
  const check = useQuery({
    queryKey: ["app-release"],
    queryFn: latestRelease,
    enabled: updatesHere,
    staleTime: 12 * 60 * 60 * 1000,
    retry: 1,
  });
  const newer =
    check.data && isNewerVersion(check.data.version, installedVersion) ? check.data : null;
  return { check, newer };
}

/** The browser downloads the file; Android then asks the person to install it. */
export function downloadUpdate() {
  Linking.openURL(`${LATEST}/emmaus.apk`).catch(() =>
    confirm({
      title: "The download did not open",
      body: "Check that your phone has a web browser, then try again.",
      yes: "Try again",
      onYes: downloadUpdate,
    }),
  );
}

/** Pops up once each time the app is opened while a newer version is waiting. */
export function useUpdateOffer(ready: boolean) {
  const { newer } = useAppUpdate();
  const path = usePathname();
  const offered = useRef<string | null>(null);
  // Never over a live room: it waits until they leave.
  const inRoom = path.includes("/room/") || path.startsWith("/invite/session/");

  useEffect(() => {
    if (!ready || inRoom || !newer || offered.current === newer.version) return;
    offered.current = newer.version;
    confirm({
      title: "A new version of Emmaus is ready",
      body: [
        `Version ${newer.version} is out. You have version ${installedVersion}.`,
        newer.notes.map((note) => `• ${note}`).join("\n"),
        "When the download finishes, open it and choose Update. You stay signed in.",
      ]
        .filter(Boolean)
        .join("\n\n"),
      yes: "Download update",
      no: "Later",
      onYes: downloadUpdate,
    });
  }, [ready, inRoom, newer]);
}
