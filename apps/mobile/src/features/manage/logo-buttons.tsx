import type { OrganizationView } from "@emmaus/shared";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { launchImageLibraryAsync } from "expo-image-picker";
import { ImageUp } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Body, Button } from "@/components/ui";
import { useChurchLogo } from "./api";
import { Problem } from "./parts";

const SIDE = 512;

/** Opens the phone's photos and gives back a small square picture, or null if none was
 * chosen. */
async function choosePicture(): Promise<string | null> {
  const picked = await launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [1, 1],
  });
  const picture = picked.assets?.[0];
  if (picked.canceled || !picture) return null;
  const small = await ImageManipulator.manipulate(picture.uri)
    .resize({ width: SIDE, height: SIDE })
    .renderAsync();
  return (await small.saveAsync({ format: SaveFormat.PNG })).uri;
}

/** Upload, change or remove the church's logo. It is saved as soon as it is chosen. */
export function LogoButtons({ church }: { church: OrganizationView }) {
  const logo = useChurchLogo();
  const [unreadable, setUnreadable] = useState<Error | null>(null);
  async function choose() {
    setUnreadable(null);
    logo.reset();
    try {
      const uri = await choosePicture();
      if (uri) logo.save(uri);
    } catch {
      setUnreadable(new Error("This picture could not be opened. Try another one."));
    }
  }
  return (
    <>
      <View style={styles.row}>
        <Button
          label={church.logoUrl ? "Change logo" : "Upload logo"}
          icon={ImageUp}
          size="sm"
          variant="secondary"
          busy={logo.isPending}
          onPress={() => void choose()}
        />
        {church.logoUrl ? (
          <Button
            label="Remove"
            size="sm"
            variant="ghost"
            disabled={logo.isPending}
            onPress={() => logo.save(null)}
          />
        ) : null}
      </View>
      {logo.isSuccess && church.logoUrl ? (
        <Body muted>Logo saved. Everyone sees it now.</Body>
      ) : null}
      <Problem errors={[logo.error, unreadable]} />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
