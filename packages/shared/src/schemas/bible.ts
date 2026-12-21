/** GET /orgs/:slug/bible/passage?ref=... Text exactly as the Bible provider returned it. */
export interface BiblePassage {
  reference: string;
  passageId: string;
  text: string;
  /** Must be shown with the text (translation licence). */
  copyright: string;
  cached: boolean;
}
