/** One in-app notification for the signed-in person in one church. */
export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  /** A path inside the web app, e.g. /c/grace/sessions/123. */
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface UnreadCount {
  count: number;
}

export interface NotificationPreferences {
  emailReminders: boolean;
  emailAnnouncements: boolean;
  inApp: boolean;
}

export interface CreateAnnouncementInput {
  title: string;
  body: string;
  sendEmail: boolean;
}

export interface AnnouncementResult {
  recipients: number;
}
