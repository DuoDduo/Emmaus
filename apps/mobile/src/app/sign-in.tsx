import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { Body, Button, Screen, Title } from "@/components/ui";
import { env } from "@/lib/env";
import { supabase } from "@/lib/supabase";
import { fonts, radius, useTheme } from "@/lib/theme";

const CODE_LENGTH = 6;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Sign in with a 6-digit code sent by email (no password, no link to tap).
 * The code is in the same branded email as the website's sign-in link, once the
 * Supabase email template includes {{ .Token }} (see docs/mobile.md).
 */
export default function SignIn() {
  const t = useTheme();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  const cleanEmail = email.trim().toLowerCase();

  async function sendCode() {
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError("Enter the email address you use for Emmaus.");
      return;
    }
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    // Same as the website: only people who already have an account can sign in here.
    const { error: sendError } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: { shouldCreateUser: false },
    });
    setBusy(false);
    if (sendError) {
      const notMember = /signups not allowed|not found/i.test(sendError.message);
      const tooSoon = /rate limit|security purposes|seconds/i.test(sendError.message);
      setError(
        notMember
          ? "We could not find an account with that email. Join Emmaus on the website first."
          : tooSoon
            ? "Please wait a minute before asking for another code."
            : "We could not send the code. Check the address and try again.",
      );
      return;
    }
    setCode("");
    setStep("code");
    setNotice(`We sent a ${CODE_LENGTH}-digit code to ${cleanEmail}.`);
  }

  async function verifyCode() {
    if (code.length !== CODE_LENGTH) {
      setError(`Enter all ${CODE_LENGTH} digits from the email.`);
      return;
    }
    setBusy(true);
    setError(undefined);
    const { error: verifyError } = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: code,
      type: "email",
    });
    setBusy(false);
    if (verifyError) {
      setError(
        /expired/i.test(verifyError.message)
          ? "That code has expired. Ask for a new one."
          : "That code is not right. Check the latest email and try again.",
      );
      return;
    }
    // Signed in: the root layout now shows the signed-in screens.
  }

  const inputStyle = [
    styles.input,
    { color: t.text, borderColor: t.line, backgroundColor: t.surface },
  ];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Screen edges={["top", "bottom"]}>
        <View style={styles.header}>
          <Text style={[styles.brand, { color: t.link }]}>Emmaus</Text>
          <Title>{step === "email" ? "Sign in" : "Enter your code"}</Title>
          <Body muted>
            {step === "email"
              ? "We will email you a 6-digit code. No password needed."
              : notice}
          </Body>
        </View>

        {step === "email" ? (
          <View style={styles.form}>
            <Text style={[styles.label, { color: t.text }]}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              style={inputStyle}
              placeholder="you@example.com"
              placeholderTextColor={t.text2}
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="send"
              onSubmitEditing={sendCode}
              accessibilityLabel="Email"
              editable={!busy}
            />
            <Button label="Email me a code" onPress={sendCode} busy={busy} />
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={[styles.label, { color: t.text }]}>6-digit code</Text>
            <TextInput
              value={code}
              onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, CODE_LENGTH))}
              style={[inputStyle, styles.code]}
              placeholder="123456"
              placeholderTextColor={t.text2}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={CODE_LENGTH}
              returnKeyType="done"
              onSubmitEditing={verifyCode}
              accessibilityLabel="Six-digit code"
              editable={!busy}
              autoFocus
            />
            <Button label="Sign in" onPress={verifyCode} busy={busy} />
            <Button label="Send a new code" variant="secondary" onPress={sendCode} />
            <Button
              label="Use a different email"
              variant="secondary"
              onPress={() => {
                setStep("email");
                setError(undefined);
                setNotice(undefined);
              }}
            />
          </View>
        )}

        {error ? (
          <Text accessibilityRole="alert" style={[styles.error, { color: t.error }]}>
            {error}
          </Text>
        ) : null}

        <View style={styles.footer}>
          <Body muted>New to Emmaus? Join your church on the website first.</Body>
          <Button
            label="Open emmaus website"
            variant="secondary"
            onPress={() => void WebBrowser.openBrowserAsync(`${env.webUrl}/join`)}
          />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: { gap: 8, marginTop: 24 },
  brand: { fontFamily: fonts.displayItalic, fontSize: 22 },
  form: { gap: 12 },
  label: { fontFamily: fonts.uiSemibold, fontSize: 15 },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: radius.card,
    paddingHorizontal: 16,
    fontFamily: fonts.ui,
    fontSize: 17,
  },
  code: { letterSpacing: 8, fontSize: 24, textAlign: "center", fontFamily: fonts.uiSemibold },
  error: { fontFamily: fonts.uiMedium, fontSize: 15 },
  footer: { gap: 12, marginTop: "auto", paddingTop: 24 },
});
