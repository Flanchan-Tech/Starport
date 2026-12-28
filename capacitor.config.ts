import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.starport.companion",
  appName: "星港",
  webDir: "dist",
  backgroundColor: "#06131f",
  server: {
    androidScheme: "https",
  },
  android: {
    path: "platforms/android",
    backgroundColor: "#06131f",
    allowMixedContent: false,
    webContentsDebuggingEnabled: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 900,
      launchAutoHide: true,
      backgroundColor: "#061522",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: false,
    },
  },
};

export default config;
