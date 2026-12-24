export const dynamic = "force-static";

/**
 * Tells Android that the Emmaus app may open this website's invitation links by itself.
 * The fingerprints are of the app's public signing certificates, not secrets. The first is
 * the EAS key (the APK shared directly); Google Play signs with its own key, so add the one
 * from Play Console > App integrity when the app is published there. See docs/mobile.md.
 */
const FINGERPRINTS = [
  "26:32:60:9E:1C:EC:6B:B6:29:E7:7F:0A:12:C9:B6:7A" +
    ":A6:7D:F4:79:16:0B:E3:BA:DF:AF:2B:43:95:C6:69:4A",
];

export function GET() {
  return Response.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "com.emmaus.app",
        sha256_cert_fingerprints: FINGERPRINTS,
      },
    },
  ]);
}
