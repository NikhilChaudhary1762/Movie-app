// Helpers that keep stored media references permanent.
//
// Videos must be stored in the database as a permanent "b2://<key>" reference.
// A pre-signed Backblaze URL (…?X-Amz-Signature=…) stops working when its
// signature expires, so it must never be stored. If one is submitted (for
// example by the admin edit form), it is converted back to "b2://<key>".

const bucketName = () => String(process.env.B2_BUCKET || "").trim();

function normalizeMediaRef(value) {
  if (typeof value !== "string") return value;
  const raw = value.trim();
  if (!raw || raw.startsWith("b2://")) return raw;

  let url;
  try {
    url = new URL(raw);
  } catch {
    return raw;
  }

  const isBackblaze = /(^|\.)backblazeb2\.com$/i.test(url.hostname);
  const isSigned =
    url.searchParams.has("X-Amz-Signature") || url.searchParams.has("X-Amz-Credential");
  if (!isBackblaze || !isSigned) return raw;

  const bucket = bucketName();
  let key = decodeURIComponent(url.pathname.replace(/^\/+/, ""));

  // Path style:    s3.<region>.backblazeb2.com/<bucket>/<key>
  // Virtual style: <bucket>.s3.<region>.backblazeb2.com/<key>
  if (bucket && key.startsWith(`${bucket}/`)) key = key.slice(bucket.length + 1);
  if (!key || key.includes("..")) return raw;
  return `b2://${key}`;
}

module.exports = { normalizeMediaRef };
