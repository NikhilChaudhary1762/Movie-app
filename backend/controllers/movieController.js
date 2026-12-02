
const Movie = require("../models/Movie");
const { normalizeMediaRef } = require("../utils/mediaRef");

// ===============================
// GET ALL MOVIES
// ===============================
const getMovies = async (req, res) => {
  try {
    const { search, genre } = req.query;

    let filter = {};

    if (search) {
      filter.title = {
        $regex: search,
        $options: "i",
      };
    }

    if (genre) {
      filter.genres = genre;
    }

    const records = await Movie.find(filter).sort({
      createdAt: -1,
    }).lean();

    // Keep media URLs private; public pages only need availability flags.
    const movies = records.map((movie) => {
      const safeMovie = { ...movie };
      safeMovie.hasWatchUrl = Boolean(safeMovie.watchUrl);
      safeMovie.hasDownloadUrl = Boolean(safeMovie.downloadUrl);
      delete safeMovie.watchUrl;
      delete safeMovie.downloadUrl;
      return safeMovie;
    });

    res.status(200).json({
      success: true,
      count: movies.length,
      movies,
    });
  } catch (error) {
    console.error("Get movies error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to fetch movies",
    });
  }
};

// ===============================
// GET SINGLE MOVIE
// ===============================
const getMovieById = async (req, res) => {
  try {
    const movie = await Movie.findById(req.params.id);

    if (!movie) {
      return res.status(404).json({
        success: false,
        message: "Movie not found",
      });
    }

    const safeMovie = movie.toObject();
    safeMovie.hasWatchUrl = Boolean(safeMovie.watchUrl);
    safeMovie.hasDownloadUrl = Boolean(safeMovie.downloadUrl);
    delete safeMovie.watchUrl;
    delete safeMovie.downloadUrl;

    res.status(200).json({
      success: true,
      movie: safeMovie,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: "Invalid movie ID",
    });
  }
};


const { getSignedVideoUrl } = require("../config/b2Storage");

// Playback never uses a time-limited link: the player streams through
// /api/movies/:id/stream, which reads the private B2 file on every request
// and therefore keeps working for as long as the user is logged in.
// The download button calls /api/movies/:id/download, which creates a fresh
// signed link at click time, so it can never be "already expired".
const getMovieAccess = async (req, res) => {
  try {
    const movie = await Movie.findById(req.params.id).select("watchUrl downloadUrl").lean();
    if (!movie) return res.status(404).json({ success: false, message: "Movie not found" });

    const isAdmin = req.user?.role === "admin";
    const watchUrl = normalizeMediaRef(movie.watchUrl || "");
    const downloadUrl = normalizeMediaRef(movie.downloadUrl || "");

    res.status(200).json({
      success: true,
      media: {
        // Admins get the stored reference so the edit form can save it back
        // unchanged. Everyone else only gets a permanent proxy marker.
        watchUrl: isAdmin ? watchUrl : (watchUrl ? "stream" : ""),
        downloadUrl: isAdmin ? downloadUrl : (downloadUrl ? "download" : ""),
        streamPath: watchUrl ? `/movies/${req.params.id}/stream` : "",
        downloadPath: downloadUrl ? `/movies/${req.params.id}/download` : "",
      },
    });
  } catch (error) {
    console.error("Movie access error:", error);
    res.status(500).json({ success: false, message: error.message || "Unable to load video access" });
  }
};

// GET /api/movies/:id/download  (login required) -> 302 to a fresh signed URL
const downloadMovie = async (req, res) => {
  try {
    const movie = await Movie.findById(req.params.id).select("downloadUrl").lean();
    if (!movie) return res.status(404).json({ success: false, message: "Movie not found" });

    const ref = normalizeMediaRef(movie.downloadUrl || "");
    if (!ref) return res.status(404).json({ success: false, message: "Download is not available" });

    const target = ref.startsWith("b2://") ? await getSignedVideoUrl(ref, 3600) : ref;
    res.set("Cache-Control", "no-store");
    return res.redirect(302, target);
  } catch (error) {
    console.error("Movie download error:", error);
    return res.status(500).json({ success: false, message: "Unable to create download link" });
  }
};

// ===============================
// CREATE MOVIE WITH VIDEO UPLOAD
// ===============================
const createMovie = async (req, res) => {
  try {
    const { title, description, poster, watchUrl, downloadUrl, ...details } = req.body || {};

    if (!title?.trim() || !description?.trim() || !poster?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Movie title, description and poster are required",
      });
    }
    if (!watchUrl || typeof watchUrl !== "string" || !watchUrl.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please upload the movie video first. Video URL is missing.",
      });
    }

    const movie = await Movie.create({
      ...details,
      title: title.trim(),
      description: description.trim(),
      poster: poster.trim(),
      watchUrl: normalizeMediaRef(watchUrl),
      downloadUrl: normalizeMediaRef(downloadUrl || ""),
      createdBy: req.user._id,
    });

    res.status(201).json({
      success: true,
      message: "Movie saved successfully",
      movie,
    });
  } catch (error) {
    console.error("Create movie error:", error);
    res.status(400).json({ success: false, message: error.message });
  }
};

// ===============================
// DELETE MOVIE
// ===============================
const deleteMovie = async (req, res) => {
  try {
    const movie = await Movie.findById(req.params.id);

    if (!movie) {
      return res.status(404).json({
        success: false,
        message: "Movie not found",
      });
    }

    await movie.deleteOne();

    res.status(200).json({
      success: true,
      message: "Movie deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ===============================
// UPDATE MOVIE
// ===============================
const updateMovie = async (req, res) => {
  try {
    const allowed = [
      "title", "description", "poster", "releaseDate", "genres",
      "language", "rating", "duration", "featured", "trailerUrl",
      "watchUrl", "downloadUrl"
    ];
    const update = {};
    for (const field of allowed) {
      if (req.body[field] !== undefined) update[field] = req.body[field];
    }
    if (typeof update.title === "string") update.title = update.title.trim();
    if (typeof update.poster === "string") update.poster = update.poster.trim();
    // Never store expiring signed links; convert them back to permanent b2:// keys.
    if (typeof update.watchUrl === "string") update.watchUrl = normalizeMediaRef(update.watchUrl);
    if (typeof update.downloadUrl === "string") update.downloadUrl = normalizeMediaRef(update.downloadUrl);
    // "stream"/"download" are display markers, never real values.
    if (update.watchUrl === "stream") delete update.watchUrl;
    if (update.downloadUrl === "download") delete update.downloadUrl;

    const movie = await Movie.findByIdAndUpdate(
      req.params.id,
      update,
      {
        new: true,
        runValidators: true,
      }
    );

    if (!movie) {
      return res.status(404).json({
        success: false,
        message: "Movie not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Movie updated successfully",
      movie,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ===============================
// EXPORT CONTROLLERS
// ===============================
module.exports = {
  getMovies,
  getMovieById,
  getMovieAccess,
  downloadMovie,
  createMovie,
  deleteMovie,
  updateMovie,
};
