# Loga ML Ai — Android APK & Google Play Store Guide

- **Package ID (Application ID)**: `in.loganathanm.ai`
- **App Name**: `Loga ML Ai`
- **Production Backend URL**: `https://ai.loganathanm.in` (configured in `src/lib/apiConfig.ts` and `VITE_API_BASE_URL`)
- **Version**: `1.0.4` (`versionCode 5`)

---

## 1. Output Files (in `release-output/`)
After running the Android build:
- **`LogaMLAi-v1.0.4-release.apk`** — signed APK for installing and testing directly on Android phones.
- **`LogaMLAi-v1.0.4-release.aab`** — signed Android App Bundle required for uploading to **Google Play Console**.
- **`playstore-icon-512.png`** — 512×512 PNG store listing icon for Google Play Console.

---

## 2. CRITICAL: Back Up Your Upload Key
Your signed Play Store upload keystore was generated locally at:
- `android/app/loga-ml-ai-upload.jks`
- `android/keystore.properties` *(gitignored — never commit to Git)*

Keep a secure backup of **both** files (e.g., encrypted cloud drive / password manager). Google Play requires this same key for every future app update.

Certificate fingerprints (for Firebase Android App & `assetlinks.json`):
- **SHA-1**: `14:39:54:60:CC:76:DB:11:2A:89:B9:1D:A9:35:26:1D:9F:F6:4D:47`
- **SHA-256**: `59:26:B2:86:42:AB:65:2C:F8:84:95:E1:60:AC:C2:58:9C:B4:25:35:84:54:79:F9:8D:9D:BD:A5:33:00:A6:62`

---

## 3. Deploy the Backend to `https://ai.loganathanm.in`
The Android app sends chat, voice transcription, live weather, plugins, shares, and code agent requests to **`https://ai.loganathanm.in`**.

On your server (VPS / Railway / Render / Fly.io):
1. Set environment variables (see `.env.example`):
   - `NODE_ENV=production`
   - `PORT=3001`
   - `DEFAULT_PROVIDER=groq`
   - `GROQ_API_KEY=<your key>`
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_SECURE_PIN`
   - `VITE_FIREBASE_*`
2. Build & start:
   ```bash
   npm install
   npm run build
   npm start
   ```
3. Point DNS `ai.loganathanm.in` to your server with HTTPS (SSL certificate via Caddy, Nginx + Certbot, or Cloudflare).

> For testing against a temporary staging server inside the installed APK, you can build with:
> `VITE_API_BASE_URL=https://your-temp-url.com npm run build:mobile`

---

## 4. Rebuild APK & AAB Anytime
```powershell
npm.cmd run build:mobile
npx.cmd cap sync android
$env:JAVA_HOME = "$env:LOCALAPPDATA\Programs\temurin-jdk-21\current"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
Set-Location android
.\gradlew.bat assembleRelease bundleRelease
```

---

## 5. Enable Native Google Sign-In & Biometrics in Android APK
- **Biometrics (Fingerprint / Face Unlock)**: Uses native Android `BiometricPrompt` (`NativeBiometricPlugin.java`). Works automatically on any Android phone that has Fingerprint or Face Unlock enabled in Phone Settings.
- **Continue with Google**: Uses native Android **Credential Manager** (`NativeGoogleAuthPlugin.java`) so Google never blocks it inside a WebView. To activate it:
  1. Open **Firebase Console → Project Settings → Your apps → Add app → Android**.
  2. Enter Package name: `in.loganathanm.ai` and **SHA-1**: `14:39:54:60:CC:76:DB:11:2A:89:B9:1D:A9:35:26:1D:9F:F6:4D:47`.
  3. Download **`google-services.json`** and save it to **`android/app/google-services.json`** *(OR copy the **Web client ID** `*.apps.googleusercontent.com` from Firebase Console → Authentication → Sign-in method → Google → Web SDK configuration and put `VITE_GOOGLE_WEB_CLIENT_ID=<id>` in `.env`)*.
  4. Verify **Google** sign-in provider is **Enabled** in Firebase Console → Authentication → Sign-in method.
  5. Rebuild the APK/AAB using section 4 above.

---

## 6. Dedicated Admin App (`Loga ML Admin`)
A separate installable Admin APK is built via the `admin` Gradle flavor so it installs side-by-side with **Loga ML Ai** without touching the user app:
- **Package ID**: `in.loganathanm.admin`
- **App Name**: `Loga ML Admin`
- **Version**: `1.0.0` (`versionCode 1`)
- **Outputs**: `release-output/LogaMLAdmin-v1.0.0-release.apk`, `release-output/LogaMLAdmin-v1.0.0-release.aab`, `release-output/playstore-admin-icon-512.png`
- **Rebuild**:
  ```powershell
  .\gradlew.bat assembleAdminRelease bundleAdminRelease
  ```
- **Google Sign-In in Admin APK** *(optional — Email + Password + Biometric + PIN work immediately)*: add Android app `in.loganathanm.admin` with the same SHA-1 (`14:39:54:60:CC:76:DB:11:2A:89:B9:1D:A9:35:26:1D:9F:F6:4D:47`) in Firebase Console, re-download `google-services.json`, and rebuild.

---

## 7. Google Play Console Checklist
1. Create app in [Google Play Console](https://play.google.com/console) (`Loga ML Ai`, Package `in.loganathanm.ai`).
2. Upload **`LogaMLAi-v1.0.4-release.aab`** to **Internal testing** first, then **Production**.
3. Upload **`playstore-icon-512.png`** + feature graphic (`1024×500`) + phone screenshots.
4. Provide a public **Privacy Policy URL** (e.g. `https://ai.loganathanm.in/privacy`) disclosing Microphone (`RECORD_AUDIO`), Approximate Location (weather), Notifications, Biometrics (`USE_BIOMETRIC`), and Firebase Auth.
5. Complete **Data Safety**, **Content Rating**, and **Target Audience** forms.
6. After uploading to Play Console, also copy the **App signing key certificate SHA-1** from Play Console → Setup → App signing and add it to your Firebase Android app (`in.loganathanm.ai`) so Play Store builds also support Google Sign-In.
