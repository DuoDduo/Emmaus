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

/** A title (also the email subject) and a body. Null means the Emmaus default. */
export interface MessageTemplate {
  title: string | null;
  body: string | null;
}

/**
 * A church's own wording for the emails and notices Emmaus sends for it
 * (GET/PUT /orgs/{slug}/message-settings, admins). Texts may use {name}, {church},
 * and in session messages {session} and {when}.
 */
export interface MessageSettings {
  senderName: string | null;
  replyTo: string | null;
  greeting: string | null;
  signature: string | null;
  reminder: MessageTemplate;
  cancelled: MessageTemplate;
}
