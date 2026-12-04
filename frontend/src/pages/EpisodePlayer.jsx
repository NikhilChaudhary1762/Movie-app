
import { useEffect, useRef, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Play,
  Clock,
  CheckCircle,
  Tv,
  ChevronLeft,
  ChevronRight,
  ListVideo,
  Film,
} from "lucide-react";

import api from "../services/api";
import Navbar from "../components/Navbar";
import Seo from "../components/Seo";
import DownloadButton from "../components/DownloadButton";
import { streamUrl, retryDelay, explainStreamFailure, MAX_RETRIES } from "../utils/stream";

const EpisodePlayer = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const videoRef = useRef(null);

  const [episode, setEpisode] = useState(null);
  const [episodes, setEpisodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [savedTime, setSavedTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [mediaError, setMediaError] = useState("");
  const [videoReload, setVideoReload] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [attempt, setAttempt] = useState(0); // 0-1 redirect, 2+ API proxy

  const progressKey = `episode-progress-${id}`;
  const retriesRef = useRef(0);
  const resumeAtRef = useRef(0);

  // Android browsers support landscape locking while the native video is fullscreen.
  useEffect(() => {
    const handleFullscreenChange = async () => {
      const isFullscreen = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      try {
        if (isFullscreen) await window.screen?.orientation?.lock?.("landscape");
        else window.screen?.orientation?.unlock?.();
      } catch (_) {
        // Orientation locking is not available on every browser/device.
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
      try { window.screen?.orientation?.unlock?.(); } catch (_) {}
    };
  }, []);

  // LOAD EPISODE
  useEffect(() => {
    let active = true;
    retriesRef.current = 0;
    resumeAtRef.current = 0;
    setAttempt(0);
    setMediaError("");

    const fetchEpisode = async () => {
      try {
        setLoading(true);
        setLoadError("");

        const res = await api.get(`/episodes/${id}`);
        const data = res.data.episode || res.data;

        if (!active) return;

        setEpisode(data);

        const saved = Number(
          localStorage.getItem(`episode-progress-${id}`) || 0
        );

        setSavedTime(saved);

        const seriesId = data.series?._id || data.series;

        const listRes = await api.get(
          `/episodes/series/${seriesId}/season/${data.seasonNumber}`
        );

        const list = listRes.data.episodes || listRes.data;

        if (active) {
          setEpisodes(Array.isArray(list) ? list : []);
        }
      } catch (error) {
        console.error("Episode error:", error);
        if (active) {
          const status = error.response?.status;
          setLoadError(status === 401 || status === 403
            ? "Please log in again to watch this episode."
            : error.response?.data?.message || error.message || "Unable to load episode.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchEpisode();

    return () => {
      active = false;
    };
  }, [id]);

  // Refresh the episode endpoint to obtain a new private B2 signed URL.
  const retryVideo = async () => {
    try {
      setRetrying(true);
      setMediaError("");
      retriesRef.current = 0;
      setAttempt(0);
      const res = await api.get(`/episodes/${id}`);
      const freshEpisode = res.data.episode || res.data;
      if (!freshEpisode?.videoUrl) {
        throw new Error("Episode API returned an empty video URL.");
      }
      setEpisode((current) => ({ ...current, ...freshEpisode }));
      setDuration(0);
      setVideoReload((value) => value + 1);
    } catch (error) {
      setMediaError(error.response?.data?.message || error.message || "Could not refresh the video URL.");
    } finally {
      setRetrying(false);
    }
  };

  const handleVideoError = async () => {
    const video = videoRef.current;
    const code = video?.error?.code;

    // Network drop / server restart / sleeping free server: reconnect and
    // continue from the same second before showing an error. After two failed
    // attempts the API streams the file itself (proxy mode, see utils/stream).
    if ((code === 2 || code === 4 || !code) && retriesRef.current < MAX_RETRIES) {
      retriesRef.current += 1;
      const nextAttempt = retriesRef.current;
      resumeAtRef.current = video?.currentTime || resumeAtRef.current;
      // Change URL and remount together, after the delay (no double loading).
      setTimeout(() => {
        setAttempt(nextAttempt);
        setVideoReload((value) => value + 1);
      }, retryDelay(nextAttempt));
      return;
    }

    const messages = {
      1: "Video loading was cancelled.",
      2: "Network error while loading the video. Check your internet connection.",
      3: "The player received the video but could not decode it. MP4 with H.264 video and AAC audio works everywhere.",
      4: "The video could not be loaded from the server."
    };
    setMediaError(messages[code] || "The video could not be loaded.");

    // Replace the generic text with the real reason from the API.
    const reason = await explainStreamFailure("episode", id);
    if (reason) setMediaError(reason);
  };

  // RESUME VIDEO
  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;

    setDuration(video.duration || 0);

    const saved = resumeAtRef.current || Number(
      localStorage.getItem(`episode-progress-${id}`) || 0
    );

    setSavedTime(saved);

    if (saved > 0 && saved < video.duration) {
      video.currentTime = saved;
      if (resumeAtRef.current) video.play().catch(() => {});
    }
  };

  // SAVE PROGRESS
  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || !video.duration) return;

    const current = video.currentTime;
    resumeAtRef.current = current;
    retriesRef.current = 0;

    localStorage.setItem(progressKey, String(current));
    setSavedTime(current);
  };

  // VIDEO COMPLETE
  const handleEnded = () => {
    localStorage.removeItem(progressKey);
    setSavedTime(0);

    const index = episodes.findIndex(
      (item) => item._id === episode._id
    );

    if (index >= 0 && index < episodes.length - 1) {
      navigate(`/watch/episode/${episodes[index + 1]._id}`);
    }
  };

  // LOADING UI
  if (loading) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen bg-[#080808] p-6">
          <div className="mx-auto max-w-7xl animate-pulse">
            <div className="mb-6 h-5 w-40 rounded bg-zinc-800" />
            <div className="aspect-video rounded-2xl bg-zinc-900" />
            <div className="mt-8 h-8 w-1/2 rounded bg-zinc-800" />
            <div className="mt-4 h-4 w-3/4 rounded bg-zinc-800" />
          </div>
        </div>
      </>
    );
  }

  // NOT FOUND
  if (!episode) {
    return (
      <>
        <Navbar />
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#080808] px-5 text-white">
          <Film size={60} className="text-zinc-700" />
          <h1 className="mt-5 text-2xl font-bold">
            {loadError ? "Unable to Load Episode" : "Episode Not Found"}
          </h1>
          <p className="mt-2 max-w-xl text-center text-zinc-500">
            {loadError || "This episode may have been removed."}
          </p>
          <button
            onClick={() => navigate(-1)}
            className="mt-6 rounded-xl bg-red-600 px-6 py-3 font-semibold hover:bg-red-700"
          >
            Go Back
          </button>
        </div>
      </>
    );
  }

  const currentIndex = episodes.findIndex(
    (item) => item._id === episode._id
  );

  const previousEpisode =
    currentIndex > 0 ? episodes[currentIndex - 1] : null;

  const nextEpisode =
    currentIndex >= 0 && currentIndex < episodes.length - 1
      ? episodes[currentIndex + 1]
      : null;

  const progressPercent =
    duration > 0
      ? Math.min((savedTime / duration) * 100, 100)
      : 0;

  // Redirect first, API proxy after two failed attempts (see utils/stream).
  const videoUrl = episode.videoUrl?.startsWith("b2://")
    ? streamUrl("episode", id, attempt)
    : (episode.videoUrl || "");

  const formatTime = (seconds) => {
    if (!seconds || !Number.isFinite(seconds)) return "00:00";

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    return hours > 0
      ? `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
      : `${minutes}:${String(secs).padStart(2, "0")}`;
  };

  return (
    <div className="min-h-screen bg-[#080808] text-white">
      <Seo
        title={`${episode.title || "Episode"} - ${episode.series?.title || "Web Series"}`}
        path={`/watch/episode/${id}`}
        noindex
      />
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">

        {/* TOP NAVIGATION */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              if (window.history.length > 1) navigate(-1);
              else navigate(`/series/${episode.series?._id || episode.series}`);
            }}
            className="inline-flex items-center gap-2 text-sm font-medium text-zinc-400 transition hover:text-white"
          >
            <ArrowLeft size={18} />
            Back
          </button>

          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/4 px-4 py-2 text-xs text-zinc-400">
            <Tv size={15} className="text-red-500" />
            <span>MovieFlex Player</span>
          </div>
        </div>

        {/* VIDEO PLAYER */}
        <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl shadow-black/50">
          <video
            key={`${id}-${videoReload}`}
            ref={videoRef}
            src={videoUrl}
            controls
            autoPlay
            playsInline
            className="mx-auto block max-h-[78vh] w-full bg-black object-contain"
            onLoadedMetadata={handleLoadedMetadata}
            onTimeUpdate={handleTimeUpdate}
            onEnded={handleEnded}
            onError={handleVideoError}
          />

          {mediaError && (
            <div role="alert" className="border-t border-red-500/20 bg-red-950/40 px-4 py-4 sm:px-6">
              <p className="text-sm font-semibold text-red-300">Video playback failed</p>
              <p className="mt-1 text-sm text-zinc-300">{mediaError}</p>
              <button
                type="button"
                onClick={retryVideo}
                disabled={retrying}
                className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {retrying ? "Refreshing video..." : "Retry video"}
              </button>
            </div>
          )}

          {/* PLAYER BOTTOM LABEL */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/5 bg-zinc-950 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span className="h-2 w-2 rounded-full bg-red-500" />
              Now Playing
            </div>

            <div className="text-xs text-zinc-500">
              {formatTime(savedTime)} / {formatTime(duration)}
            </div>
          </div>
        </div>

        {/* PROGRESS */}
        <div className="mt-5 rounded-xl border border-white/5 bg-white/2 p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 font-medium text-zinc-300">
              <Clock size={16} className="text-red-500" />
              Watch Progress
            </span>
            <span className="font-semibold text-red-500">
              {Math.floor(progressPercent)}%
            </span>
          </div>

          <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-linear-to-r from-red-600 to-red-400 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* EPISODE DETAILS + SIDEBAR */}
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]">

          {/* LEFT CONTENT */}
          <section>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <span className="rounded-md bg-red-600/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-red-500">
                Season {episode.seasonNumber}
              </span>

              <span className="text-sm text-zinc-500">
                Episode {episode.episodeNumber}
              </span>

              {episode.duration && (
                <span className="flex items-center gap-1 text-sm text-zinc-500">
                  <Clock size={14} />
                  {episode.duration}
                </span>
              )}
            </div>

            <h1 className="text-2xl font-black leading-tight sm:text-4xl">
              {episode.title}
            </h1>

            <p className="mt-4 max-w-3xl text-sm leading-7 text-zinc-400 sm:text-base">
              {episode.description || "Enjoy watching this episode on MovieFlex."}
            </p>

            {/* EPISODE NAVIGATION */}
            <div className="mt-8 flex flex-wrap items-center gap-3">

              {previousEpisode ? (
                <Link
                  to={`/watch/episode/${previousEpisode._id}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/4 px-5 py-3 text-sm font-semibold transition hover:bg-white/10"
                >
                  <ChevronLeft size={18} />
                  Previous
                </Link>
              ) : (
                <button
                  disabled
                  className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl bg-zinc-900 px-5 py-3 text-sm text-zinc-600"
                >
                  <ChevronLeft size={18} />
                  Previous
                </button>
              )}

              {nextEpisode ? (
                <Link
                  to={`/watch/episode/${nextEpisode._id}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold transition hover:bg-red-700"
                >
                  Next Episode
                  <ChevronRight size={18} />
                </Link>
              ) : (
                <button
                  disabled
                  className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl bg-zinc-900 px-5 py-3 text-sm text-zinc-600"
                >
                  Next Episode
                  <ChevronRight size={18} />
                </button>
              )}

            </div>

            {/* DOWNLOAD */}
            {(episode.downloadUrl || episode.videoUrl) && (
              <div className="mt-4">
                <DownloadButton
                  kind="episode"
                  id={id}
                  title={episode.title || `Episode ${episode.episodeNumber}`}
                  subtitle={`${episode.series?.title || "Web Series"} · S${episode.seasonNumber} E${episode.episodeNumber}`}
                  poster={episode.thumbnail || ""}
                  seriesId={episode.series?._id || episode.series || ""}
                  seriesTitle={episode.series?.title || ""}
                  season={episode.seasonNumber}
                  episode={episode.episodeNumber}
                />
              </div>
            )}
          </section>

          {/* RIGHT SIDEBAR */}
          <aside className="h-fit overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/50">

            <div className="flex items-center justify-between border-b border-white/5 px-5 py-4">
              <div className="flex items-center gap-2">
                <ListVideo size={18} className="text-red-500" />
                <h2 className="font-bold">Episodes</h2>
              </div>

              <span className="text-xs text-zinc-500">
                {episodes.length} Episodes
              </span>
            </div>

            <div className="max-h-125 space-y-2 overflow-y-auto p-3">
              {episodes.length > 0 ? (
                episodes.map((item, index) => {
                  const isCurrent = item._id === episode._id;

                  const watchedTime = Number(
                    localStorage.getItem(`episode-progress-${item._id}`) || 0
                  );

                  return (
                    <Link
                      key={item._id}
                      to={`/watch/episode/${item._id}`}
                      className={`group flex gap-3 rounded-xl p-3 transition ${
                        isCurrent
                          ? "border border-red-500/20 bg-red-600/10"
                          : "border border-transparent hover:bg-white/4"
                      }`}
                    >
                      <div className="relative flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-zinc-800">
                        {item.thumbnail ? (
                          <img
                            src={item.thumbnail}
                            alt={item.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Film size={22} className="text-zinc-600" />
                        )}

                        <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition group-hover:opacity-100">
                          <Play size={20} fill="white" />
                        </div>

                        {watchedTime > 0 && (
                          <div className="absolute bottom-0 left-0 h-1 w-full bg-zinc-700">
                            <div className="h-full w-1/3 bg-red-500" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex items-center gap-2 text-xs text-zinc-500">
                          EP {String(index + 1).padStart(2, "0")}
                          {isCurrent && (
                            <span className="text-red-500">• Playing</span>
                          )}
                        </div>

                        <h3 className={`line-clamp-2 text-sm font-semibold ${
                          isCurrent ? "text-red-400" : "text-zinc-200"
                        }`}>
                          {item.title}
                        </h3>

                        {item.duration && (
                          <p className="mt-1 text-xs text-zinc-500">
                            {item.duration}
                          </p>
                        )}
                      </div>

                      {isCurrent && (
                        <CheckCircle
                          size={16}
                          className="mt-1 shrink-0 text-red-500"
                        />
                      )}
                    </Link>
                  );
                })
              ) : (
                <p className="p-5 text-center text-sm text-zinc-500">
                  No episodes available.
                </p>
              )}
            </div>
          </aside>
        </div>
      </main>

      {/* FOOTER */}
      <footer className="mt-12 border-t border-white/5 py-6 text-center text-xs text-zinc-600">
        MovieFlex • Premium Streaming Experience
      </footer>
    </div>
  );
};

export default EpisodePlayer;
