import type { CsvCell } from "@emmaus/shared";
import { FileSpreadsheet } from "lucide-react-native";
import { useState } from "react";
import { Button, Message } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import { shareTable } from "@/lib/share-table";

/** Makes a spreadsheet of what is on screen, to save on the phone or send. */
export function ShareTableButton({
  name,
  header,
  rows,
}: {
  name: string;
  header: string[];
  rows: () => CsvCell[][];
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function share() {
    setBusy(true);
    setError(undefined);
    try {
      await shareTable(name, header, rows());
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        label="Save or send as a spreadsheet"
        icon={FileSpreadsheet}
        size="sm"
        variant="secondary"
        busy={busy}
        onPress={() => void share()}
      />
      <Message text={error} />
    </>
  );
}
