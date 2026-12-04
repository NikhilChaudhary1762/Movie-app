const express = require("express");
const router = express.Router();

const {
  getMovies,
  getMovieById,
  getMovieAccess,
  createMovie,
  deleteMovie,
  updateMovie
} = require("../controllers/movieController");

const protect = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");
const streamAuth = require("../middleware/streamAuth");
const {
  streamMovie,
  checkMovie,
  requireUser,
  downloadMovie,
  downloadLinkMovie,
} = require("../controllers/mediaStreamController");

router.get("/", getMovies);

// Playback is public; login is optional.
router.get("/:id/stream", streamAuth, streamMovie);
router.get("/:id/stream-check", checkMovie);
router.get("/:id/access", streamAuth, getMovieAccess);

// Downloads need a logged-in user.
// download-link -> JSON { url, filename, size } (used by the Android app)
// download      -> 302 to a fresh signed URL (used by the browser)
router.get("/:id/download-link", streamAuth, requireUser, downloadLinkMovie);
router.get("/:id/download", streamAuth, requireUser, downloadMovie);

router.get("/:id", getMovieById);

router.post("/", protect, admin, createMovie);
router.delete("/:id", protect, admin, deleteMovie);
router.put("/:id", protect, admin, updateMovie);

module.exports = router;
