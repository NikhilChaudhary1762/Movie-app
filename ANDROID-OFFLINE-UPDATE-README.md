# MovieFlex Android – Offline downloads update

This update keeps the existing MovieFlex website design and adds:
- Download movie/episode files into the app's private storage on Android.
- A **Downloads** page to play saved videos offline and delete them.
- Video rendering with `object-fit: contain`, supporting both portrait and landscape source videos.
- Launcher icon generated from the existing `frontend/public/favicon.svg`.
- Local bundled app shell (no remote `server.url`) so the Downloads screen can open without internet.

## Important
- Downloads require internet and a signed-in account when you save them.
- Offline playback works after a complete download and while the video remains in app storage.
- The server must allow the existing `/api/movies/:id/download` and `/api/episodes/:id/download` endpoints for the signed-in user.
- The app can show its offline library without internet; browsing new catalogue items still requires internet.
- This is an Android-native feature; ordinary desktop web browsing does not store offline files.

## Build on Windows
Open PowerShell in `frontend` and run:

```powershell
npm install
npm run build
npx cap sync android
npx cap open android
```

Then in Android Studio use **Build → Generate App Bundles or APKs → Build APK(s)**.

APK path:
`frontend/android/app/build/outputs/apk/debug/app-debug.apk`

## Existing project
The `android` folder is included. If you already have an older project open in Android Studio, close it and open the `frontend/android` folder from this updated ZIP.
