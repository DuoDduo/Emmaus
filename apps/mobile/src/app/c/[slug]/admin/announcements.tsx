import { useState } from "react";
import { confirm } from "@/components/dialog";
import { CheckRow } from "@/components/form";
import { Button, Card, Message, TextField } from "@/components/ui";
import { useAnnounce } from "@/features/manage/api";
import { ManagePage, Problem } from "@/features/manage/parts";

/** One message to every active member, in the app and by email. */
export default function Announcements() {
  const announce = useAnnounce();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const ready = title.trim().length >= 3 && Boolean(body.trim());

  function send() {
    announce.mutate(
      { title: title.trim(), body: body.trim(), sendEmail },
      {
        onSuccess: () => {
          setTitle("");
          setBody("");
        },
      },
    );
  }

  return (
    <ManagePage title="Announcements" intro="Send one message to every member." minimum="leader">
      {(church) => (
        <Card>
          <TextField
            label="Title"
            input={{ value: title, onChangeText: setTitle, maxLength: 160 }}
          />
          <TextField
            label="Message"
            input={{ value: body, onChangeText: setBody, multiline: true, maxLength: 1000 }}
          />
          <CheckRow
            label="Also send by email"
            description="Only to members who have not turned announcement emails off."
            checked={sendEmail}
            onChange={setSendEmail}
          />
          <Problem errors={[announce.error]} />
          <Message
            tone="ok"
            text={announce.data ? `Sent to ${announce.data.recipients} members.` : undefined}
          />
          <Button
            label="Send announcement"
            disabled={!ready}
            busy={announce.isPending}
            onPress={() =>
              confirm({
                title: `Send this to every member of ${church.name}?`,
                body: title.trim(),
                yes: "Send",
                onYes: send,
              })
            }
          />
        </Card>
      )}
    </ManagePage>
  );
}
