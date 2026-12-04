import { useState } from "react";
import { uploadVideoChunks } from "../services/chunkUpload";

export default function MovieUpload({ onUploaded }) {
  const [file, setFile] = useState(null);
  const [watchUrl, setWatchUrl] = useState("");
  const [manualUrl, setManualUrl] = useState("");
  const [mode, setMode] = useState("file");
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0] || null;
    setWatchUrl("");
    setProgress(0);
    setMessage("");
    if (!selected) { setFile(null); return; }
    if (!selected.name.toLowerCase().endsWith(".mp4")) {
      setFile(null);
      e.target.value = "";
      setMessage("Please select an MP4 video (H.264 + AAC recommended).");
      return;
    }
    setFile(selected);
    setMessage("MP4 selected. Ready to upload.");
  };

  const submitManualUrl = () => {
    const value = manualUrl.trim();
    if (!/^https?:\/\//i.test(value) && !/^b2:\/\//i.test(value)) {
      setMessage("Enter a valid https:// video URL or b2:// storage key.");
      return;
    }
    setWatchUrl(value);
    setMessage("Manual video link added. Save the movie to finish.");
    onUploaded?.(value);
  };

  const handleUpload = async () => {
    if (!file) { setMessage("Please select an MP4 video."); return; }
    setLoading(true); setProgress(0); setMessage("Starting resumable B2 upload..."); setWatchUrl("");
    try {
      const result = await uploadVideoChunks(file, { onProgress:setProgress, onMessage:setMessage });
      const url = result.watchUrl || result.videoUrl;
      if (!url) throw new Error("Upload completed but video URL was not returned.");
      setWatchUrl(url); setMessage("MP4 uploaded successfully! Save the movie to finish.");
      onUploaded?.(url);
    } catch (error) {
      console.error("Movie upload error:", error);
      setMessage(error.response?.data?.message || error.message || "Upload failed. Select the same file again to resume.");
    } finally { setLoading(false); }
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(watchUrl); setMessage("Watch URL copied!"); }
    catch { setMessage("Unable to copy URL."); }
  };

  return (
    <div className="dashboard-panel">
      <h2>Movie Video</h2>
      <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:12 }}>
        <button type="button" className={mode === "file" ? "primary-btn" : ""} onClick={() => setMode("file")}>Upload video file</button>
        <button type="button" className={mode === "link" ? "primary-btn" : ""} onClick={() => setMode("link")}>Add video link manually</button>
      </div>

      {mode === "file" ? (
        <>
          <p>Upload MP4 directly to private Backblaze B2 storage.</p>
          <p style={{ fontSize:12, opacity:0.75 }}>Recommended: MP4 container, H.264 video, yuv420p and AAC audio.</p>
          <input type="file" accept=".mp4,video/mp4" onChange={handleFileChange} disabled={loading} />
          {file && <div><p>Selected: {file.name}</p><p>Size: {(file.size / 1024 / 1024).toFixed(2)} MB</p></div>}
          {loading && <div style={{ marginTop:15 }}>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:8 }}><span>B2 chunk upload</span><span>{progress}%</span></div>
            <div style={{ width:"100%", height:12, background:"#333", borderRadius:10, overflow:"hidden" }}>
              <div style={{ width:`${progress}%`, height:"100%", background:"#e50914", transition:"width .2s" }} />
            </div>
          </div>}
          <button type="button" className="primary-btn" onClick={handleUpload} disabled={loading || !file}>{loading ? `Uploading ${progress}%` : "Upload MP4 Video"}</button>
        </>
      ) : (
        <div style={{ display:"grid", gap:10 }}>
          <label htmlFor="manual-movie-video-url">Video URL (https://) or B2 key (b2://)</label>
          <input id="manual-movie-video-url" type="text" value={manualUrl} onChange={(e) => setManualUrl(e.target.value)} placeholder="https://example.com/movie.mp4" />
          <button type="button" className="primary-btn" onClick={submitManualUrl}>Use This Video Link</button>
          <p style={{ fontSize:12, opacity:0.75 }}>Use a direct video file URL that allows playback and HTTP byte-range requests. YouTube watch-page links are not direct video files.</p>
        </div>
      )}

      {message && <p>{message}</p>}
      {watchUrl && <div><label>Video reference added</label><input readOnly value={watchUrl} /><button type="button" onClick={copy}>Copy URL</button></div>}
    </div>
  );
}
