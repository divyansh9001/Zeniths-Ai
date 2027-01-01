# ZENITHS AI — Deploy & Android APK Build Guide

## 1. Deploy to Vercel
- Push repo to GitHub and import into Vercel.
- `vercel.json` automatically configures `outputDirectory: "web"`, clean URLs, and camera `Permissions-Policy` headers.
- No build step required.

## 2. Deploy to Render
- Create a **Static Site** (or import Blueprint using `render.yaml`).
- **Publish Directory**: `web`
- **Build Command**: *(leave empty)*

## 3. Build Android APK with Capacitor
Prerequisites: Node.js 18+, Android Studio (with Android SDK & Java 17).

```bash
# 1. Install Capacitor dependencies
npm install

# 2. Create Android project (first time only)
npm run cap:add:android

# 3. Sync web/ assets into Android project
npm run cap:sync

# 4. Open in Android Studio to build & sign APK
npm run cap:open
```

### Required Android Permissions
In `android/app/src/main/AndroidManifest.xml` (after `cap add android`), ensure:
```xml
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.VIBRATE" />
<uses-permission android:name="android.permission.WAKE_LOCK" />
```

### Command-line Debug APK (without opening Android Studio UI)
```bash
cd android
./gradlew assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk
```
