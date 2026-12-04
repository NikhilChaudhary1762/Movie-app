const express = require("express");
const router = express.Router();
const protect = require("../middleware/authMiddleware");
const admin = require("../middleware/adminMiddleware");
const streamAuth = require("../middleware/streamAuth");
const {
  streamEpisode,
  checkEpisode,
  requireUser,
  downloadEpisode,
  downloadLinkEpisode,
} = require("../controllers/mediaStreamController");

const {
  getAllEpisodes,
  getEpisodeById,
  createEpisode,
  updateEpisode,
  deleteEpisode,
  getEpisodesBySeriesAndSeason,
} = require("../controllers/episodeController");

// Playback is public; login is optional.
router.get("/:id/stream", streamAuth, streamEpisode);
router.get("/:id/stream-check", checkEpisode);

// Downloads need a logged-in user.
router.get("/:id/download-link", streamAuth, requireUser, downloadLinkEpisode);
router.get("/:id/download", streamAuth, requireUser, downloadEpisode);

// Episode lists.
router.get("/series/:seriesId/season/:seasonNumber", getEpisodesBySeriesAndSeason);
router.get("/", protect, admin, getAllEpisodes);
router.get("/:id", getEpisodeById);

// Only administrators may create, edit, or delete episodes.
router.post("/", protect, admin, createEpisode);
router.put("/:id", protect, admin, updateEpisode);
router.delete("/:id", protect, admin, deleteEpisode);

module.exports = router;
