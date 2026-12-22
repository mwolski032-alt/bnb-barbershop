import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.bnbbarber.biz",
  appName: "BNB Biz",
  webDir: "dist/client",
  backgroundColor: "#101010",
  plugins: {
    PushNotifications: {
      presentationOptions: ["alert", "sound", "badge"],
    },
  },
};

export default config;
