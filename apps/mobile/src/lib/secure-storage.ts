import * as SecureStore from "expo-secure-store";

/**
 * Keeps the Supabase sign-in in the phone's secure keychain (iOS Keychain, Android
 * Keystore). A session is often bigger than the ~2 KB SecureStore advises per value, so
 * it is split into chunks: `<key>.n` holds the count, `<key>.0`, `<key>.1`... the parts.
 */
const CHUNK = 1800;

const countKey = (key: string) => `${key}.n`;
const partKey = (key: string, i: number) => `${key}.${i}`;

async function removeParts(key: string): Promise<void> {
  const count = Number(await SecureStore.getItemAsync(countKey(key))) || 0;
  await Promise.all(
    Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(partKey(key, i))),
  );
  await SecureStore.deleteItemAsync(countKey(key));
}

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const count = Number(await SecureStore.getItemAsync(countKey(key))) || 0;
    if (!count) return null;
    const parts = await Promise.all(
      Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(partKey(key, i))),
    );
    // A missing part means the value was half-written: treat it as signed out.
    if (parts.some((part) => part === null)) return null;
    return parts.join("");
  },

  async setItem(key: string, value: string): Promise<void> {
    await removeParts(key);
    const parts: string[] = [];
    for (let i = 0; i < value.length; i += CHUNK) parts.push(value.slice(i, i + CHUNK));
    await Promise.all(parts.map((part, i) => SecureStore.setItemAsync(partKey(key, i), part)));
    await SecureStore.setItemAsync(countKey(key), String(parts.length));
  },

  async removeItem(key: string): Promise<void> {
    await removeParts(key);
  },
};
