import * as SecureStore from "expo-secure-store";

/** Where this person was reading, and in which translation, kept on this phone. */
const PASSAGE = "emmaus.bible.passage";
const TRANSLATION = "emmaus.bible.translation";

/** The road to Emmaus: where the website's reader opens too. */
const FIRST_PASSAGE = "Luke 24:13-35";

function read(key: string): string | null {
  try {
    return SecureStore.getItem(key);
  } catch {
    return null;
  }
}

// If it cannot be saved, the reader simply opens at the first passage next time.
const save = (key: string, value: string) =>
  void SecureStore.setItemAsync(key, value).catch(() => undefined);

export const lastPassage = () => read(PASSAGE) || FIRST_PASSAGE;
export const saveLastPassage = (reference: string) => save(PASSAGE, reference);

/** Empty for the church's own default. */
export const lastTranslation = () => read(TRANSLATION) || undefined;
export const saveLastTranslation = (id: string | undefined) => save(TRANSLATION, id ?? "");
