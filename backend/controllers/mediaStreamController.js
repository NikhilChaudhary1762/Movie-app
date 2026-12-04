const { pipeline } = require("stream");
const Episode = require("../models/Episode");
const Movie = require("../models/Movie");
const b2 = require("../config/b2Storage");
const { normalizeMediaRef } = require("../utils/mediaRef");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const HEAD_TTL_MS = 10 * 60 * 1000;
const headCache = new Map(); // "b2://key" -> { at, info }

// Existence / size check with a short in-memory cache so that seeking and
// retries do not hit Backblaze again and again.
async function getHeadCached(ref) {
  const hit = headCache.get(ref);
  if (hit && Date.now() - hit.at < HEAD_TTL_MS) return hit.info;
  const info = await b2.headVideoObject(ref);
  headCache.set(ref, { at: Date.now(), info });
  if (headCache.size > 500) headCache.delete(headCache.keys().next().value);
  return info;
}

// Turns any storage error into a stable { http, code, message } triple.
// The 502 you used to see for every problem is now split into precise causes.
function classifyError(err) {
  const status = err?.$metadata?.httpStatusCode;
  const name = String(err?.name || err?.Code || err?.code || "");
  const msg = String(err?.message || "");

  if (/configuration error/i.test(msg)) {
    return {
      http: 503,
      code: "B2_CONFIG",
      message: "Video storage is not configured correctly on the server (Backblaze B2 environment variables).",
    };
  }
  if (status === 404 || /NoSuchKey|NotFound/i.test(name)) {
    return {
      http: 404,
      code: "VIDEO_FILE_MISSING",
      message: "Video file was not found in storage. It may have been deleted or its stored path is wrong.",
    };
  }
  if (/NoSuchBucket/i.test(name)) {
    return {
      http: 502,
      code: "B2_BUCKET",
      message: "Storage bucket was not found. Check B2_BUCKET on the server.",
    };
  }
  if (status === 401 || status === 403 || /InvalidAccessKeyId|SignatureDoesNotMatch|AccessDenied|Forbidden|Unauthorized/i.test(name)) {
    return {
      http: 502,
      code: "B2_AUTH",
      message: "Video storage rejected the server credentials. The Backblaze key is wrong or cannot read this bucket.",
    };
  }
  if (/ENOTFOUND|ECONN|ETIMEDOUT|EAI_AGAIN|TimeoutError|socket hang up|NetworkingError/i.test(name + " " + msg)) {
    return {
      http: 502,
      code: "B2_NETWORK",
      message: "Server could not reach video storage. Please try again in a moment.",
    };
  }
  return {
    http: 502,
    code: "B2_UPSTREAM",
    message: "Video storage returned an unexpected error. Please try again.",
  };
}

function sendMediaError(res, err, context) {
  const info = classifyError(err);
  console.error(`[media:${context}] ${info.code}`, {
    name: err?.name,
    message: err?.message,
    status: err?.$metadata?.httpStatusCode,
    requestId: err?.$metadata?.requestId,
  });
  if (res.headersSent) return res.end();
  res.set("Cache-Control", "no-store");
  return res.status(info.http).json({
    success: false,
    code: info.code,
    message: info.message,
    storageStatus: err?.$metadata?.httpStatusCode || null,
  });
}

function isHardFailure(err) {
  const { code } = classifyError(err);
  return code === "B2_CONFIG" || code === "VIDEO_FILE_MISSING" || code === "B2_AUTH" || code === "B2_BUCKET";
}

// Checks one stored media reference without streaming it.
async function checkMedia(rawValue) {
  const value = normalizeMediaRef(rawValue || "");
  if (!value) return { ok: false, code: "NO_VIDEO", message: "No video is attached to this item." };
  if (/^https?:\/\//i.test(value)) return { ok: true, kind: "external-url" };
  if (!value.startsWith("b2://")) return { ok: false, code: "BAD_REF", message: "Unsupported video reference." };
  try {
    const info = await getHeadCached(value);
    return { ok: true, kind: "b2", sizeMB: Math.round((info.size / 1048576) * 10) / 10, contentType: info.contentType };
  } catch (err) {
    const c = classifyError(err);
    return { ok: false, code: c.code, message: c.message };
  }
}

// ---------------------------------------------------------------------------
// Streaming
// ---------------------------------------------------------------------------

// Streams the private file through this API with full HTTP Range support.
// Used when a redirect to Backblaze is not possible or has failed before.
async function proxyMedia(req, res, ref, info) {
  const range = req.headers.range;
  let object;
  try {
    object = await b2.getVideoObject(ref, range);
  } catch (err) {
    if (err?.$metadata?.httpStatusCode === 416) {
      res.status(416).set("Content-Range", `bytes */${info?.size || 0}`);
      return res.end();
    }
    return sendMediaError(res, err, "proxy");
  }

  const partial = Boolean(range && object.ContentRange);
  res.status(partial ? 206 : 200);
  res.set({
    "Content-Type": object.ContentType || b2.getContentType(ref),
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
  });
  if (object.ContentLength != null) res.set("Content-Length", String(object.ContentLength));
  if (object.ContentRange) res.set("Content-Range", object.ContentRange);
  if (object.ETag) res.set("ETag", object.ETag);

  pipeline(object.Body, res, (err) => {
    // Browsers abort range requests all the time while seeking; that is normal.
    if (err && err.code !== "ERR_STREAM_PREMATURE_CLOSE" && err.code !== "ECONNRESET") {
      console.error("[media:proxy] stream error:", err.message);
    }
  });
}

async function serveMedia(req, res, rawValue) {
  const value = normalizeMediaRef(rawValue || "");
  if (!value) {
    return res.status(404).json({ success: false, code: "NO_VIDEO", message: "Video is not attached" });
  }
  if (/^https?:\/\//i.test(value)) return res.redirect(302, value);
  if (!value.startsWith("b2://")) {
    return res.status(400).json({ success: false, code: "BAD_REF", message: "Unsupported video reference" });
  }

  try {
    // 1) Make sure the file really exists and the key can read it, so the
    //    player gets a precise error instead of a blank 502.
    let info = null;
    try {
      info = await getHeadCached(value);
    } catch (err) {
      if (isHardFailure(err)) return sendMediaError(res, err, "stream-head");
      console.warn("[media] HEAD check failed, continuing:", err?.name, err?.message);
    }

    // 2) Proxy mode on request (?mode=proxy) or globally (STREAM_MODE=proxy).
    if (req.query.mode === "proxy" || process.env.STREAM_MODE === "proxy") {
      return proxyMedia(req, res, value, info);
    }

    // 3) Default: short redirect to a signed Backblaze URL. Video bytes then
    //    flow directly from Backblaze to the phone, not through Render.
    const url = await b2.getSignedVideoUrl(value, 6 * 60 * 60);
    res.set("Cache-Control", "no-store");
    return res.redirect(302, url);
  } catch (err) {
    return sendMediaError(res, err, "stream");
  }
}

exports.streamEpisode = async (req, res) => {
  try {
    const item = await Episode.findById(req.params.id).select("videoUrl").lean();
    if (!item) return res.status(404).json({ success: false, code: "NOT_FOUND", message: "Episode not found" });
    return serveMedia(req, res, item.videoUrl);
  } catch (e) {
    return res.status(400).json({ success: false, code: "BAD_ID", message: "Invalid episode ID" });
  }
};

exports.streamMovie = async (req, res) => {
  try {
    const item = await Movie.findById(req.params.id).select("watchUrl").lean();
    if (!item) return res.status(404).json({ success: false, code: "NOT_FOUND", message: "Movie not found" });
    return serveMedia(req, res, item.watchUrl);
  } catch (e) {
    return res.status(400).json({ success: false, code: "BAD_ID", message: "Invalid movie ID" });
  }
};

// GET /api/episodes/:id/stream-check and /api/movies/:id/stream-check
// Always answers 200 with { ok, code, message } so the player can show the
// real reason after playback fails (a <video> element cannot read the body of
// a failed request).
exports.checkEpisode = async (req, res) => {
  try {
    const item = await Episode.findById(req.params.id).select("videoUrl").lean();
    if (!item) return res.json({ success: true, ok: false, code: "NOT_FOUND", message: "Episode not found" });
    res.set("Cache-Control", "no-store");
    return res.json({ success: true, ...(await checkMedia(item.videoUrl)) });
  } catch (e) {
    return res.json({ success: true, ok: false, code: "BAD_ID", message: "Invalid episode ID" });
  }
};

exports.checkMovie = async (req, res) => {
  try {
    const item = await Movie.findById(req.params.id).select("watchUrl").lean();
    if (!item) return res.json({ success: true, ok: false, code: "NOT_FOUND", message: "Movie not found" });
    res.set("Cache-Control", "no-store");
    return res.json({ success: true, ...(await checkMedia(item.watchUrl)) });
  } catch (e) {
    return res.json({ success: true, ok: false, code: "BAD_ID", message: "Invalid movie ID" });
  }
};

// ---------------------------------------------------------------------------
// Downloads
// ---------------------------------------------------------------------------

// Downloads need a logged-in user (streaming stays public).
exports.requireUser = (req, res, next) => {
  if (req.user) return next();
  return res.status(401).json({
    success: false,
    code: "LOGIN_REQUIRED",
    message: "Please log in to download.",
  });
};

async function buildDownload(rawRef, niceName) {
  const ref = normalizeMediaRef(rawRef || "");
  if (!ref) {
    const e = new Error("Download is not available");
    e.userCode = "NO_FILE";
    throw e;
  }
  if (!ref.startsWith("b2://")) {
    return { url: ref, filename: niceName || "video.mp4", size: 0, contentType: "video/mp4" };
  }
  let info = { size: 0, contentType: "video/mp4" };
  try {
    info = await getHeadCached(ref);
  } catch (err) {
    if (isHardFailure(err)) throw err;
  }
  const { url, filename } = await b2.getSignedDownloadUrl(ref, 2 * 60 * 60, niceName);
  return { url, filename, size: info.size || 0, contentType: info.contentType || "video/mp4" };
}

async function findDownloadSource(kind, id) {
  if (kind === "movie") {
    const movie = await Movie.findById(id).select("title releaseDate downloadUrl watchUrl").lean();
    if (!movie) return null;
    const year = movie.releaseDate ? new Date(movie.releaseDate).getFullYear() : "";
    return {
      ref: movie.downloadUrl || movie.watchUrl || "",
      name: `${movie.title || "Movie"}${year ? ` (${year})` : ""}`,
    };
  }
  const ep = await Episode.findById(id)
    .select("title seasonNumber episodeNumber downloadUrl videoUrl series")
    .populate("series", "title")
    .lean();
  if (!ep) return null;
  const pad = (n) => String(Number(n) || 0).padStart(2, "0");
  return {
    ref: ep.downloadUrl || ep.videoUrl || "",
    name: `${ep.series?.title || "Series"} S${pad(ep.seasonNumber)}E${pad(ep.episodeNumber)}${ep.title ? ` - ${ep.title}` : ""}`,
  };
}

function downloadHandler(kind, mode) {
  return async (req, res) => {
    try {
      const source = await findDownloadSource(kind, req.params.id);
      if (!source) {
        return res.status(404).json({
          success: false,
          code: "NOT_FOUND",
          message: kind === "movie" ? "Movie not found" : "Episode not found",
        });
      }
      const dl = await buildDownload(source.ref, source.name);
      res.set("Cache-Control", "no-store");
      if (mode === "redirect") return res.redirect(302, dl.url);
      return res.json({
        success: true,
        url: dl.url,
        filename: dl.filename,
        size: dl.size,
        contentType: dl.contentType,
        expiresIn: 2 * 60 * 60,
      });
    } catch (err) {
      if (err?.userCode === "NO_FILE") {
        return res.status(404).json({ success: false, code: "NO_FILE", message: "Download is not available for this title." });
      }
      return sendMediaError(res, err, `download-${kind}`);
    }
  };
}

exports.downloadMovie = downloadHandler("movie", "redirect");
exports.downloadEpisode = downloadHandler("episode", "redirect");
exports.downloadLinkMovie = downloadHandler("movie", "json");
exports.downloadLinkEpisode = downloadHandler("episode", "json");

exports.checkMedia = checkMedia;
exports.classifyError = classifyError;
