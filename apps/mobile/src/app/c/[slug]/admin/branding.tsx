import type { OrganizationView } from "@emmaus/shared";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChurchMark } from "@/components/church-mark";
import { Body, Button, Card, Message, TextField } from "@/components/ui";
import { useUpdateChurch } from "@/features/manage/api";
import { ManagePage, Problem, Section } from "@/features/manage/parts";
import { fonts, useTheme } from "@/lib/theme";

const HEX = /^#[0-9a-f]{6}$/i;

/** Colours to pick from in one tap; any other can be typed. */
const COLORS = [
  "#1F4030",
  "#2B2A5C",
  "#1D4E89",
  "#0F766E",
  "#6B4FA0",
  "#8C1C3F",
  "#B3541E",
  "#8A6D1B",
  "#374151",
];

/** The church's colour, logo, tagline and welcome, with a preview. */
export default function Branding() {
  return (
    <ManagePage title="Branding" intro="How your church looks across Emmaus." minimum="pastor">
      {(church) => <Form key={church.id} church={church} />}
    </ManagePage>
  );
}

function Form({ church }: { church: OrganizationView }) {
  const t = useTheme();
  const update = useUpdateChurch();
  const [tagline, setTagline] = useState(church.tagline ?? "");
  const [welcome, setWelcome] = useState(church.welcomeMessage ?? "");
  const [logoUrl, setLogoUrl] = useState(church.logoUrl ?? "");
  const [color, setColor] = useState(church.brandColor ?? COLORS[0]!);

  const goodColor = HEX.test(color);
  const problem =
    logoUrl.trim() && !logoUrl.trim().startsWith("https://")
      ? "The logo link must start with https://"
      : !goodColor
        ? "Use a colour like #2B2A5C"
        : undefined;
  const look = {
    name: church.name,
    logoUrl: problem ? null : logoUrl.trim() || null,
    brandColor: goodColor ? color : null,
  };

  return (
    <>
      <Section title="Preview">
        <Card>
          <View style={[styles.strip, { backgroundColor: goodColor ? color : t.line }]} />
          <View style={styles.preview}>
            <ChurchMark church={look} size={48} />
            <Text style={[styles.name, { color: t.text }]}>{church.name}</Text>
          </View>
          <Body muted>{tagline || "Your tagline appears here."}</Body>
        </Card>
      </Section>
      <Card>
        <TextField
          label="Tagline"
          input={{
            value: tagline,
            onChangeText: setTagline,
            maxLength: 160,
            placeholder: "A family walking the Word together",
          }}
        />
        <TextField
          label="Welcome message"
          hint="Shown at the top of your church's home page."
          input={{ value: welcome, onChangeText: setWelcome, multiline: true, maxLength: 500 }}
        />
        <TextField
          label="Logo link"
          input={{
            value: logoUrl,
            onChangeText: setLogoUrl,
            keyboardType: "url",
            autoCapitalize: "none",
            autoCorrect: false,
            placeholder: "https://…/logo.png",
          }}
        />
        <View style={styles.colors}>
          {COLORS.map((option) => {
            const chosen = option === color.toUpperCase();
            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen }}
                accessibilityLabel={`Colour ${option}`}
                onPress={() => setColor(option)}
                style={[styles.ring, { borderColor: chosen ? t.text : "transparent" }]}
              >
                <View style={[styles.color, { backgroundColor: option }]} />
              </Pressable>
            );
          })}
        </View>
        <TextField
          label="Church colour"
          hint="Your colour marks your church. Buttons keep Emmaus colours so they stay readable."
          input={{
            value: color,
            onChangeText: setColor,
            maxLength: 7,
            autoCapitalize: "characters",
            autoCorrect: false,
          }}
        />
        <Message text={problem} />
        <Problem errors={[update.error]} />
        <Message tone="ok" text={update.isSuccess ? "Saved." : undefined} />
        <Button
          label="Save branding"
          disabled={Boolean(problem)}
          busy={update.isPending}
          onPress={() =>
            update.save({
              tagline: tagline.trim() || null,
              welcomeMessage: welcome.trim() || null,
              logoUrl: logoUrl.trim() || null,
              brandColor: color.toUpperCase(),
            })
          }
        />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  strip: { height: 4, borderRadius: 2 },
  preview: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { flex: 1, fontFamily: fonts.display, fontSize: 20, lineHeight: 26 },
  colors: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  ring: { padding: 3, borderWidth: 2, borderRadius: 24 },
  color: { width: 38, height: 38, borderRadius: 19 },
});
