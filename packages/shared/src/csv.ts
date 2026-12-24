/** Spreadsheet (CSV) text, the same on the website and in the app. */

export type CsvCell = string | number | boolean | null | undefined;

/** Cells that could start a spreadsheet formula are prefixed with an apostrophe, so a
 * name like "=SUM(...)" stays text when the file is opened in Excel or Sheets. */
function cell(value: CsvCell): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: string[], rows: CsvCell[][]): string {
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
}

/** The byte-order mark makes Excel read names with accents correctly. */
export const CSV_START = "\uFEFF";

/** "2026-12-21" for file names. */
export function fileDate(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}
