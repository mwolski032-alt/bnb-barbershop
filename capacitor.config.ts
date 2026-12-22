import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.bnbbarber.biz",
  appName: "BNB Biz",
  webDir: "dist/client",
  server: {
    // Private BNB Biz builds use a Netlify draft of this branch so Netlify functions
    // and the Firebase-backed admin panel remain available inside the installed app.
    url: "https://6b2a94df8969705da52707a1--bnbbarber.netlify.app",
  },
  backgroundColor: "#101010",
  plugins: {
    FirebaseAuthentication: {
      providers: ["google.com"],
    },
    PushNotifications: {
      presentationOptions: ["alert", "sound", "badge"],
    },
  },
};

export default config;
