import { CSV_START, toCsv, type CsvCell } from "@emmaus/shared";

export { fileDate, toCsv } from "@emmaus/shared";

/** Builds a CSV file in the browser and downloads it. */
export function downloadCsv(fileName: string, header: string[], rows: CsvCell[][]): void {
  const blob = new Blob([CSV_START, toCsv(header, rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
