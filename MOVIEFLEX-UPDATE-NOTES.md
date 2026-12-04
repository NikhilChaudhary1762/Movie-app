# MovieFlex update notes — 03 Dec 2026

This package includes the requested source-code changes.

## Changes
1. Added a global previous-page button in the navigation bar. Android hardware Back now goes back through WebView history instead of immediately exiting the app.
2. Added landscape orientation locking while the episode video is in fullscreen (where the Android/browser supports orientation locking).
3. Movie admin upload now supports both uploading an MP4 to B2 and entering a direct video URL / permanent `b2://` key manually.
4. Movie and episode playback/download endpoints are public; login/email is no longer required to watch or download. Episode download falls back to its playback file, and movie download falls back to its watch file when no separate download file is set.
5. Changed B2 playback from proxy-streaming the entire video through Render to redirecting to a short-lived signed B2 URL. This lets the browser request byte ranges directly from B2 and avoids Render proxy streaming timeouts that were returning 502.

## Required after extracting
### Frontend / Android
From `MovieFlex-Android-App/frontend`:
```powershell
npm install
npm run build
npx cap sync android
```
Then build the APK from Android Studio or:
```powershell
cd android
.\gradlew.bat assembleDebug
```

### Backend deployment
Deploy the updated `MovieFlex-Android-App/backend` folder to the existing Render backend service. The backend changes do not take effect until Render has redeployed.

### Backblaze B2
Keep the existing B2 environment variables. Ensure the bucket CORS policy allows the MovieFlex frontend origin (`https://movieflex98.onrender.com`) for `GET` and `HEAD`. Since playback now redirects the browser to B2, the bucket must permit signed GET requests and support HTTP Range requests.

## Important
- Public playback/download means anyone who has the movie/episode page URL can access its video. This intentionally removes account/email gating as requested.
- Manually entered external links must be direct video-file URLs (not a YouTube watch-page URL). External hosting must allow playback from the MovieFlex app.
- A 502 caused by incorrect B2 credentials, missing object, or insufficient B2 permissions still requires correcting the Render/B2 configuration. The updated stream route logs the B2 signing error details to Render logs.
- Existing uploaded video objects and database records are not deleted or replaced by this update.
