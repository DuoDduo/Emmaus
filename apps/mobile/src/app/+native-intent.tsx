import { goAfterSignIn } from "@/lib/after-sign-in";
import { appPath, followLink, isOpenToAll, isWebLink, openLink } from "@/lib/links";

/**
 * Links that open the app from outside: website addresses the phone hands to Emmaus, and
 * emmaus:// ones. Everything that needs a sign-in goes through "/", which waits for it.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    const target = appPath(path);
    if (!target) {
      if (!isWebLink(path)) return path;
      // A website page the app does not have.
      setTimeout(() => openLink(path), 0);
      return initial ? "/" : null;
    }
    if (!initial) {
      setTimeout(() => void followLink(path), 0);
      return null;
    }
    if (isOpenToAll(target)) return target;
    goAfterSignIn(target);
    return "/";
  } catch {
    return "/";
  }
}
