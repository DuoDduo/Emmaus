"use client";

import type { BibleTranslation } from "@emmaus/shared";
import { Select } from "@/components/ui";
import { useBibleTranslations, useChosenTranslation } from "../bible-api";

function label(t: BibleTranslation): string {
  return t.abbreviation && !t.name.includes(t.abbreviation)
    ? `${t.name} (${t.abbreviation})`
    : t.name;
}

/** Choose the translation to read in, grouped by language. Hidden while there is only one. */
export function TranslationSelect() {
  const list = useBibleTranslations();
  const [chosen, choose] = useChosenTranslation();

  const translations = list.data?.translations ?? [];
  if (translations.length < 2) return null;
  const known = translations.some((t) => t.id === chosen);
  const value = known ? chosen : list.data?.defaultId;

  const byLanguage = new Map<string, BibleTranslation[]>();
  for (const t of translations) {
    const language = t.language || "Other";
    byLanguage.set(language, [...(byLanguage.get(language) ?? []), t]);
  }

  return (
    <Select
      label="Translation"
      value={value}
      onChange={(event) =>
        choose(event.target.value === list.data?.defaultId ? "" : event.target.value)
      }
    >
      {[...byLanguage.entries()].map(([language, items]) => (
        <optgroup key={language} label={language}>
          {items.map((t) => (
            <option key={t.id} value={t.id}>
              {label(t)}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );
}
