const express = require("express");
const Movie = require("../models/Movie");
const Series = require("../models/Series");

const router = express.Router();

const escapeXml = (value) =>
  String(value).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]));

// GET /api/seo/sitemap.xml - every movie and web series page, always current.
router.get("/sitemap.xml", async (_req, res) => {
  try {
    const site = String(process.env.SITE_URL || process.env.FRONTEND_URL || "https://movieflex98.onrender.com")
      .split(",")[0].trim().replace(/\/+$/, "");

    const [movies, series] = await Promise.all([
      Movie.find().select("_id updatedAt poster title").lean(),
      Series.find().select("_id updatedAt poster title").lean(),
    ]);

    const url = (path, lastmod, priority, changefreq, image) => `  <url>
    <loc>${escapeXml(site + path)}</loc>${lastmod ? `\n    <lastmod>${new Date(lastmod).toISOString()}</lastmod>` : ""}
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>${image && /^https?:\/\//.test(image.poster || "") ? `
    <image:image><image:loc>${escapeXml(image.poster)}</image:loc><image:title>${escapeXml(image.title || "")}</image:title></image:image>` : ""}
  </url>`;

    const body = [
      url("/", null, "1.0", "daily"),
      url("/movies", null, "0.9", "daily"),
      url("/series", null, "0.9", "daily"),
      ...movies.map((m) => url(`/movies/${m._id}`, m.updatedAt, "0.8", "weekly", m)),
      ...series.map((s) => url(`/series/${s._id}`, s.updatedAt, "0.8", "weekly", s)),
    ].join("\n");

    res.set("Content-Type", "application/xml; charset=utf-8");
    res.set("Cache-Control", "public, max-age=3600");
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${body}
</urlset>
`);
  } catch (error) {
    console.error("Sitemap error:", error.message);
    res.status(500).send("Sitemap unavailable");
  }
});

module.exports = router;
