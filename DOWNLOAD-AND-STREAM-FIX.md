# MovieFlex: Download feature + stream 502 fix

## 1. Kya naya hai

### Downloads (movie + web series)
- **Movie page**: "Download" button (login chahiye). Android app mein file phone ke private storage mein save hoti hai aur **bina internet** chalti hai. Website par browser ka normal download chalta hai.
- **Web series**: har episode card par chhota download icon (progress ring ke saath), episode player page par Download button, aur season page par **"Download Season N"** (episodes ek-ek karke queue mein download hote hain).
- **Downloads page** (menu mein "Downloads", sirf Android app mein): saari downloaded movies / series, storage used, play, delete, delete all, retry. Offline player next/previous episode aur resume support karta hai.
- Internet band hone par app niche banner dikhata hai "Open Downloads". Login ab offline ya server so raha ho to **logout nahi hota** (pehle network error par token delete ho jata tha).
- Download ke baad file size check hota hai; adhoori file "downloaded" nahi maani jaati.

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

> `npm install` zaroor chalayein: naya plugin `@capacitor/filesystem` add hua hai. `cap sync` usko Android project mein register kar dega. Is zip mein purane `dist/` aur `android/.../assets/public` hata diye hain taaki purana build galti se na chale; build ke baad wo dobara ban jaate hain.

**Website (Render static)**: frontend dobara build/deploy karein taaki wahan bhi stream fallback aur Download button aa jaye.

## 4. Limits (jo jaanna zaroori hai)
- Download tab tak chalta hai jab tak app process zinda ho. App band/kill ho to download "interrupted" ho jaata hai, Retry se dobara shuru.
- Native plugin download **abort** nahi kar sakta: Cancel dabane par item turant hat jaata hai aur file transfer khatam hote hi delete ho jaati hai (queue aage badh jaati hai).
- Resume (beech se) support nahi, Retry poori file dobara download karta hai.
- Downloads app ke private storage mein hain (uninstall par delete, gallery mein nahi dikhte).
- Sirf wahi content download karein jiske aapke paas rights hain.

## 5. Kaise test kiya
- Backend: fake B2 + fake DB ke saath 13 tests (redirect, proxy 206 Range, missing file, bad key, config error, stream-check, login-required downloads) pass.
- Download engine: fake Android plugins ke saath 18 tests (queue, progress, cancel, error, truncated file, retry, persist, delete) pass.
- Poora frontend esbuild se bundle hua (syntax/imports theek).
- **Nahi hua**: asli Vite build, Android Studio build, asli phone par test, aur live Render/B2 (is environment mein internet aur Android SDK nahi hai). Isliye APK banane ke baad ek movie aur ek episode download + offline play zaroor check karein.
