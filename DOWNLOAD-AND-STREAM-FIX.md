# MovieFlex: Download feature + stream 502 fix

## 1. Kya naya hai

### Downloads (movie + web series): browser se
- **Movie page, episode page aur har episode card** par Download button (login chahiye).
- Button dabane par file ka **original (signed) link browser mein khulta hai** aur browser (Chrome) khud download karta hai. App ke andar kuch store nahi hota, koi internal downloader nahi.
- Android app mein link phone ke browser mein khulta hai; website par seedha browser download.
- Purana "server error 400" internal downloader se aata tha (wo signed link ko dobara encode karta tha). Ab wo hata diya.
- Server purana ho (naya `/download-link` route na ho) to app apne aap purane `/download` route par chala jaata hai.
- Login ab offline ya server so raha ho to logout nahi hota.

### 502 stream error fix
Error `stream?token=... 502 Bad Gateway` backend ke storage (Backblaze B2) se aata hai. Ab:
- Backend har problem ko alag code deta hai (pehle sab kuch 502):
  - `VIDEO_FILE_MISSING` (404): file B2 mein nahi mili / path galat
  - `B2_AUTH` (502): B2 key galat ya bucket read permission nahi
  - `B2_CONFIG` (503): Render env variables missing/galat
  - `B2_NETWORK`, `B2_BUCKET`, `B2_UPSTREAM`
- Player ab 6 baar retry karta hai. **Pehle 2 try redirect, phir backend khud video stream karta hai (`?mode=proxy`, Range support)**. Isse tab bhi chalta hai jab phone seedha Backblaze tak nahi pahunch pata.
- Aakhri fail par player asli wajah dikhata hai (`/stream-check`), generic message nahi.
- App khulte hi server ko "wake" ping jaata hai (Render free sleep).
- Node `keepAliveTimeout` 120s kiya (Render/Cloudflare ke beech random 502 rokta hai).
- Android app ke liye CORS origins add kiye (`https://localhost`, `capacitor://localhost`): inke bina app API call hi nahi kar sakta tha.

## 2. Pehle ye karein (502 ka asli kaaran dhoondhne ke liye)

Backend deploy karne ke baad browser mein kholein:

```
https://movieflex99.onrender.com/api/health/storage?episode=6af1cc71d5ad4aab3fde90a1
```

Result padhein:
- `missingEnv` khali nahi / `b2Configured:false` -> Render Environment mein `B2_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET`, `B2_ENDPOINT` (https://s3.<region>.backblazeb2.com), `B2_REGION` check karein.
- `bucketAccess.code = B2_AUTH` -> B2 Application Key ko us bucket par **readFiles** (aur listFiles) permission chahiye. Key galat/expire ho to nayi banayein.
- `episode.code = VIDEO_FILE_MISSING` -> episode ka `videoUrl` jis file ko point karta hai wo bucket mein nahi hai. Admin panel mein dobara upload / sahi path.
- Sab `ok:true` ho to ab video chalna chahiye.

Agar redirect kabhi na chale, Render env mein `STREAM_MODE=proxy` daal dein (hamesha backend se stream; Render free par slow ho sakta hai).

## 3. Deploy / build

**Backend (Render)**: `backend` folder deploy karein. Koi naya npm package nahi.

**Android app** (Windows PowerShell, `frontend` folder mein):
```powershell
.\setup-android.ps1
```
ya manually: `npm install` -> `npm run build` -> `npx cap sync android` -> `npx cap open android` -> Android Studio mein Build APK.

> Is zip mein purane `dist/` aur `android/.../assets/public` hata diye hain taaki purana build galti se na chale; build ke baad wo dobara ban jaate hain.

**Website (Render static)**: frontend dobara build/deploy karein taaki wahan bhi stream fallback aur Download button aa jaye.

## 4. Note
- Sirf wahi content download karein jiske aapke paas rights hain.
- `npm install` ke baad `npm run build` aur `npx cap sync android` se APK banayein (`setup-android.ps1` ye sab karta hai).
- Test: backend ke 13 mock tests pass; poora frontend esbuild se bundle hua. Asli Vite/Android build aur phone test yahan nahi ho paya, isliye APK banane ke baad ek movie aur episode ka Download check karein.
