/** The website's questions and answers (apps/web/src/app/(site)/faq/page.tsx). Four answers
 * are reworded where the app works differently: signing in, joining, registering and handing
 * a church on. Keep the two in step. */
export const QUESTIONS: { question: string; answer: string }[] = [
  {
    question: "How do I sign in?",
    answer:
      "Type your email and password on the sign-in page. If you have no password or forgot " +
      "it, ask for a sign-in code by email instead, or choose “Forgot your password?”. Codes " +
      "work once and expire, so ask for a new one if it is old.",
  },
  {
    question: "The sign-in email has not arrived.",
    answer:
      "Look in your spam or promotions folder, and check the address you typed. Wait a " +
      "minute before asking again: sign-in emails are limited per hour.",
  },
  {
    question: "How do I join my church?",
    answer:
      "There are two ways in. An invitation link from your church lets you in straight " +
      "away: sign in with the email it was sent to. Or find the church by name and choose " +
      "Ask to join, if the church allows it: an admin approves the request, then the " +
      "church appears under Your churches.",
  },
  {
    question: "Why am I waiting to be let in to a session?",
    answer:
      "Church members go straight in once a leader has started the session. Guests wait until " +
      "a leader lets them in, and so does everyone in a private session, or after being " +
      "taken out. Keep the page open; it moves you in by itself.",
  },
  {
    question: "Can I listen without video?",
    answer:
      "Yes. Voice rooms are audio only, and in any room you can keep your camera off. " +
      "Recordings uploaded as audio play as audio.",
  },
  {
    question: "Who can see my Bible notes?",
    answer: "Only you. Your notes and bookmarks are private, even from your pastors and leaders.",
  },
  {
    question: "How do I stop emails?",
    answer:
      "Open the church, then Notifications, and turn off the emails you do not want. " +
      "Reminders are sent only for sessions you asked to be reminded about.",
  },
  {
    question: "How do I register a church?",
    answer:
      "Sign in, then choose Register a church under Your churches. It opens the Emmaus " +
      "website, where you fill in the form. The Emmaus team reviews every church.",
  },
  {
    question: "Can I hand my church to someone else?",
    answer:
      "Yes. The owner opens Manage > Settings and chooses Hand the " +
      "church on. The new owner must already be a member. You stay on as an admin.",
  },
  {
    question: "How do I delete my account?",
    answer:
      "Open Your account and choose Ask to delete my account. If you own a church, hand it " +
      "on or close it first. You can take the request back until it has been carried out.",
  },
];
