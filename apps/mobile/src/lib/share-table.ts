import { CSV_START, fileDate, toCsv, type CsvCell } from "@emmaus/shared";
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

const folder = () => new Directory(Paths.cache, "spreadsheets");

/** Forgets files made earlier: they hold people's names and emails. Run before making a
 * new one and when signing out, not straight after sharing, because the app that receives
 * a file may still be reading it. */
export function clearSharedTables() {
  try {
    const old = folder();
    if (old.exists) old.delete();
  } catch {
    // The phone clears this folder itself when it needs the space.
  }
}

/** Makes a spreadsheet and opens the phone's own share sheet, to save or send it. */
export async function shareTable(name: string, header: string[], rows: CsvCell[][]) {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("This phone cannot share files. Download it from the website instead.");
  }
  clearSharedTables();
  const target = folder();
  target.create({ intermediates: true });
  const file = new File(target, `${name}-${fileDate()}.csv`);
  await file.write(CSV_START + toCsv(header, rows));
  await Sharing.shareAsync(file.uri, {
    mimeType: "text/csv",
    UTI: "public.comma-separated-values-text",
    dialogTitle: "Save or send the spreadsheet",
  });
}
