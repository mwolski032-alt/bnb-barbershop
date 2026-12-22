import { getApps, initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";
import { Capacitor } from "@capacitor/core";
import { getAuth, indexedDBLocalPersistence, initializeAuth } from "firebase/auth";

const readEnv = (key: string, fallback: string) => {
  const processValue =
    typeof process !== "undefined" ? (process.env[key] as string | undefined) : undefined;
  const importMetaValue = import.meta.env[key] as string | undefined;

  return processValue || importMetaValue || fallback;
};

const configuredAuthDomain = readEnv(
  "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  "bnbbarber-9a7bd.firebaseapp.com",
);
const authDomain =
  typeof window !== "undefined" && window.location.hostname === "bnbbarber.netlify.app"
    ? window.location.host
    : configuredAuthDomain;

const firebaseConfig = {
  apiKey: readEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "AIzaSyATrBnGXzcxUR8r6Y-AeAeXDVPeKAjrymU"),
  authDomain,
  databaseURL: readEnv(
    "NEXT_PUBLIC_FIREBASE_DATABASE_URL",
    "https://bnbbarber-9a7bd-default-rtdb.europe-west1.firebasedatabase.app",
  ),
  projectId: readEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "bnbbarber-9a7bd"),
  storageBucket: readEnv("NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET", "bnbbarber-9a7bd.firebasestorage.app"),
  messagingSenderId: readEnv("NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID", "100630377058"),
  appId: readEnv("NEXT_PUBLIC_FIREBASE_APP_ID", "1:100630377058:web:6cb84e6a208220153f173b"),
  measurementId: readEnv("NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID", "G-KJCB540XC8"),
};

export const firebaseApp = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

// Persist the web Firebase session inside the native Android shell. Native Google sign-in is
// exchanged for a web credential by booking-home.tsx so the existing Firebase-backed panel can
// keep using its normal user and ID token.
if (Capacitor.isNativePlatform()) {
  try {
    initializeAuth(firebaseApp, { persistence: indexedDBLocalPersistence });
  } catch {
    // Another module may already have initialized Firebase Auth.
    getAuth(firebaseApp);
  }
} else {
  getAuth(firebaseApp);
}

export const realtimeDb = getDatabase(firebaseApp);
