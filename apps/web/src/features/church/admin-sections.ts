import type { OrgRole } from "@emmaus/shared";
import {
  BarChart3,
  CalendarPlus,
  CreditCard,
  LayoutDashboard,
  type LucideIcon,
  Megaphone,
  MessageSquareText,
  Palette,
  ScrollText,
  Settings,
  UserPlus,
  UsersRound,
} from "lucide-react";

export type AdminSectionLink = {
  path: string;
  label: string;
  minimum: OrgRole;
  icon: LucideIcon;
  /** One line for the shortcut tiles. */
  hint: string;
};

/**
 * The church's management pages, in three groups. The side nav, the overview's
 * shortcuts and the church home all read this list, so each role sees the same set.
 */
export const ADMIN_GROUPS: { title: string; sections: AdminSectionLink[] }[] = [
  {
    title: "Gatherings",
    sections: [
      {
        path: "admin",
        label: "Overview",
        minimum: "leader",
        icon: LayoutDashboard,
        hint: "Counts and setup",
      },
      {
        path: "admin/sessions",
        label: "Sessions",
        minimum: "leader",
        icon: CalendarPlus,
        hint: "Plan, share and run schedules",
      },
      {
        path: "admin/announcements",
        label: "Announcements",
        minimum: "leader",
        icon: Megaphone,
        hint: "Message every member",
      },
    ],
  },
  {
    title: "People",
    sections: [
      {
        path: "admin/members",
        label: "Members",
        minimum: "leader",
        icon: UserPlus,
        hint: "Join requests, invites and roles",
      },
      {
        path: "admin/groups",
        label: "Groups",
        minimum: "pastor",
        icon: UsersRound,
        hint: "Cells and ministries",
      },
      {
        path: "admin/reports",
        label: "Attendance",
        minimum: "pastor",
        icon: BarChart3,
        hint: "Who came, over time",
      },
    ],
  },
  {
    title: "Church",
    sections: [
      {
        path: "admin/branding",
        label: "Branding",
        minimum: "pastor",
        icon: Palette,
        hint: "Logo, colour and welcome",
      },
      {
        path: "admin/messages",
        label: "Email wording",
        minimum: "pastor",
        icon: MessageSquareText,
        hint: "How your emails and notices read",
      },
      {
        path: "admin/billing",
        label: "Billing",
        minimum: "admin",
        icon: CreditCard,
        hint: "Plan and payments",
      },
      {
        path: "admin/settings",
        label: "Settings",
        minimum: "pastor",
        icon: Settings,
        hint: "Church details and who can join",
      },
      {
        path: "admin/audit",
        label: "Audit log",
        minimum: "admin",
        icon: ScrollText,
        hint: "Who changed what",
      },
    ],
  },
];

/** The sections this role can open, in order, optionally without the overview. */
export function sectionsFor(
  can: (minimum: OrgRole) => boolean,
  { withOverview = true } = {},
): AdminSectionLink[] {
  return ADMIN_GROUPS.flatMap((group) => group.sections).filter(
    (section) => can(section.minimum) && (withOverview || section.path !== "admin"),
  );
}
