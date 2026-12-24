import { router, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { goAfterSignIn } from "./after-sign-in";
import { env } from "./env";
import { supabase } from "./supabase";

const TAB_PAGES = new Map([
  ["", ""],
  ["schedule", "/schedule"],
  ["bible", "/bible"],
  ["library", "/library"],
  ["directory", "/people"],
  ["people", "/people"],
  ["admin", "/manage"],
  ["manage", "/manage"],
]);

/** Manage pages the app has. Billing stays on the website. */
const ADMIN_PAGES = new Set([
  "announcements",
  "audit",
  "branding",
  "groups",
  "members",
  "messages",
  "reports",
  "sessions",
  "settings",
]);

const PLAIN_PAGES = new Set(["churches", "account", "help", "support", "register", "find-church"]);

/** The path of an Emmaus link: a plain path, a website address or an emmaus:// address.
 * Null for any other site. */
function pathOf(link: string): string | null {
  let path = link;
  if (link.startsWith("emmaus://")) path = `/${link.slice("emmaus://".length)}`;
  else if (link.startsWith(`${env.webUrl}/`)) path = link.slice(env.webUrl.length);
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  return path.replace(/[?#].*$/, "").replace(/(.)\/+$/, "$1");
}

/**
 * The app's screen for an Emmaus link, such as one in a notification or an invitation.
 * Null when the app has no such screen, so the caller can open the website instead.
 */
export function appPath(link: string): string | null {
  const path = pathOf(link);
  if (path === null) return null;
  const [first = "", second, third = "", ...rest] = path.slice(1).split("/");

  if (first === "guest" && second && !third) return `/invite/session/${second}`;
  if (first === "invite" && second === "session" && third && !rest.length) return path;
  // A church's invitation. Emmaus staff invitations (/invite/staff/...) stay on the website.
  if (first === "invite" && second && !third) return path;
  if (first === "support" && second && !third) return `/support/${second}`;
  if (PLAIN_PAGES.has(first) && !second) return `/${first}`;
  if (first !== "c" || !second) return null;

  const church = `/c/${second}`;
  const [id, ...more] = rest;
  const tab = TAB_PAGES.get(third);
  if (!id && tab !== undefined) return `${church}${tab}`;
  if (third === "notifications" && !id) return `${church}/notifications`;
  if ((third === "sessions" || third === "recordings") && id && !more.length) {
    return `${church}/${third}/${id}`;
  }
  if (third === "admin" && id && ADMIN_PAGES.has(id)) {
    // A session's quiz is written on the session's own page here.
    if (id === "sessions" && more[0]) return `${church}/admin/sessions/${more[0]}`;
    if (!more.length) return `${church}/admin/${id}`;
  }
  return null;
}

/** Whether a link is an address on the Emmaus website. */
export const isWebLink = (link: string) => link.startsWith(`${env.webUrl}/`);

/** Pages anyone may open, signed in or not. */
export const isOpenToAll = (path: string) => path === "/help" || path.startsWith("/invite/");

/** Goes to a link: inside the app when it has the page, otherwise on the website. */
export function openLink(link: string) {
  const path = appPath(link);
  if (path) {
    // The tabs are already open underneath: go back to them instead of stacking a copy.
    const isTab = /^\/c\/[^/]+(\/(schedule|bible|library|people|manage))?$/.test(path);
    if (isTab) router.dismissTo(path as Href);
    // The church's tabs go underneath, so Back leads into the church.
    else router.push(path as Href, { withAnchor: true });
    return;
  }
  const web = pathOf(link);
  if (web) void WebBrowser.openBrowserAsync(`${env.webUrl}${web}`);
}

/** Follows a link from outside the app (a notification, another app) while Emmaus is open.
 * Someone signed out signs in first, then continues to it. */
export async function followLink(link: string) {
  const path = appPath(link);
  if (path && !isOpenToAll(path)) {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      goAfterSignIn(path);
      router.push("/sign-in");
      return;
    }
  }
  openLink(link);
}
