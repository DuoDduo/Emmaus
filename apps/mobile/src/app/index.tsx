import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { hasSeenOnboarding } from "@/lib/first-run";

/** Where the app opens: your churches when signed in; otherwise the introduction the first
 * time, and the welcome screen after that. */
export default function Index() {
  const { session } = useAuth();
  const [seen, setSeen] = useState<boolean>();

  useEffect(() => {
    void hasSeenOnboarding().then(setSeen);
  }, []);

  if (session) return <Redirect href="/churches" />;
  if (seen === undefined) return null;
  return <Redirect href={seen ? "/welcome" : "/onboarding"} />;
}
