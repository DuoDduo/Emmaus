/** GET /orgs/:slug/bible/passage?ref=... Text exactly as the Bible provider returned it. */
export interface BiblePassage {
  reference: string;
  passageId: string;
  text: string;
  /** Must be shown with the text (translation licence). */
  copyright: string;
  cached: boolean;
}

/** A personal note on a passage (GET /orgs/:slug/bible/notes). No body: a bookmark. */
export interface BibleNote {
  id: string;
  reference: string;
  passageId: string;
  body: string | null;
  createdAt: string;
  updatedAt: string;
}
