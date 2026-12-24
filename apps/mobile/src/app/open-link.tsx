import { router, type Href } from "expo-router";
import { useState } from "react";
import { Button, Card, Message, PageTitle, Screen, TextField } from "@/components/ui";
import { appPath } from "@/lib/links";

/** For an invitation that opened in the browser, or was sent as text: paste it here. */
export default function OpenLink() {
  const [link, setLink] = useState("");
  const [error, setError] = useState<string>();

  function open() {
    const path = appPath(link.trim());
    if (path?.startsWith("/invite/")) router.replace(path as Href);
    else setError("That is not an Emmaus invitation. Copy the whole link and try again.");
  }

  return (
    <Screen edges={["bottom"]}>
      <PageTitle
        title="Open an invitation"
        intro="Paste the link your church sent you, to a session or to join the church."
      />
      <Card>
        <TextField
          label="Invitation link"
          input={{
            value: link,
            onChangeText: (value) => {
              setLink(value);
              setError(undefined);
            },
            autoCapitalize: "none",
            autoCorrect: false,
            keyboardType: "url",
            placeholder: "https://…/invite/…",
            onSubmitEditing: open,
          }}
        />
        <Message text={error} />
        <Button label="Open" disabled={!link.trim()} onPress={open} />
      </Card>
    </Screen>
  );
}
