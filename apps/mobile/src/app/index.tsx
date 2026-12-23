import { Redirect } from "expo-router";
import { useAuth } from "@/features/auth/auth-provider";

/** The app's first screen: your churches when signed in, otherwise sign-in. */
export default function Index() {
  const { session } = useAuth();
  return <Redirect href={session ? "/churches" : "/sign-in"} />;
}
