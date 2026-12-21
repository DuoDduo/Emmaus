/** Builds a CSV file in the browser and downloads it. Cells that could start a
 * spreadsheet formula are prefixed with an apostrophe, so a name like "=SUM(...)" stays
 * text when the file is opened in Excel or Sheets. */

type Cell = string | number | boolean | null | undefined;

function cell(value: Cell): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
}

export function downloadCsv(fileName: string, header: string[], rows: Cell[][]): void {
  // The byte-order mark makes Excel read names with accents correctly.
  const blob = new Blob(["\uFEFF", toCsv(header, rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** "2026-12-21" for file names. */
export function fileDate(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}
