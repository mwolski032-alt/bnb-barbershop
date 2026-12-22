# BNB Biz for Android

This Android application is kept on the `codex/bnb-biz-android` branch. It uses the existing BNB Firebase project and the same barber/owner accounts as the website.

## Android app registration

The Firebase Android app is registered as `com.bnbbarber.biz` (nickname `BNB Biz`) in project `bnbbarber-9a7bd`.

Download its `google-services.json` from Firebase Console and save it as `android/app/google-services.json`. The Firebase config file is intentionally local and is not committed.

Add the SHA-1 and SHA-256 fingerprints of the debug signing key to this Android app in Firebase Console before trying native Google sign-in. These can be displayed with the JDK `keytool` and the standard Android debug keystore at `%USERPROFILE%\.android\debug.keystore`.

## Build a private debug APK

Set `JAVA_HOME` to JDK 21 and `ANDROID_HOME` to the installed Android SDK, then run:

```powershell
npm run typecheck
npm run build
npx cap sync android
Push-Location android
.\gradlew.bat assembleDebug
Pop-Location
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

## Connect the app to the live BNB panel

The web panel calls the existing Netlify functions as well as Firebase. The Android WebView therefore needs to load a hosted version of the BNB web app that includes the Capacitor native-auth and native-push integration. Use the branch deployment for `codex/bnb-biz-android`; keep the production `main` deployment separate. Set that branch URL as the Capacitor `server.url` for the private APK build, then re-sync and rebuild.

Native Android FCM tokens share the existing `notificationTokens/{uid}` collection. The Netlify notification sender change that targets the BNB owner as well as the assigned barber must be present in the branch deployment for owner notifications to arrive.

The home-screen widget is a later native step. Its data should come from owner/barber appointments rather than the public booking view.
