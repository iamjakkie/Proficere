import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import type { Video, VideoItem } from "@progress-island/shared";
import { formatWatchTime } from "@progress-island/shared";
import { api } from "../api";

type Player = {
  destroy: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getVideoData: () => { video_id?: string; title?: string };
};

type PlayerApi = {
  Player: new (
    element: HTMLElement,
    options: {
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: Player }) => void;
        onStateChange?: (event: { data: number; target: Player }) => void;
      };
    },
  ) => Player;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
};

declare global {
  interface Window {
    YT?: PlayerApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

function loadYoutubeApi(): Promise<PlayerApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  return new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT?.Player) resolve(window.YT);
      else reject(new Error("YouTube player did not load."));
    };
    if (!document.querySelector("script[src='https://www.youtube.com/iframe_api']")) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.onerror = () => reject(new Error("YouTube player did not load."));
      document.body.appendChild(script);
    }
  });
}

export function VideoWatchPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<Player | null>(null);
  const [video, setVideo] = useState<Video | null>(null);
  const [items, setItems] = useState<VideoItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<Video | null>(null);
  const itemId = params.get("item");

  videoRef.current = video;
  const currentItem = items.find((item) => item.youtubeId === itemId) ?? items[0] ?? null;

  useEffect(() => {
    if (!id) return;
    api<{ video: Video; items: VideoItem[] }>(`/api/videos/${id}`)
      .then((data) => {
        setVideo(data.video);
        setItems(data.items);
      })
      .catch((err: Error) => setError(err.message));
  }, [id]);

  useEffect(() => {
    if (!video || !hostRef.current || video.kind === "channel") return;
    if (video.kind === "playlist" && !currentItem) return;
    let cancelled = false;
    let timer = 0;
    const host = hostRef.current;
    host.replaceChildren();
    const mount = document.createElement("div");
    host.appendChild(mount);
    const playId = video.kind === "playlist" ? currentItem!.youtubeId : video.youtubeId;
    const startAt = video.kind === "playlist" ? currentItem!.watchedSeconds : video.watchedSeconds;

    async function save(player: Player) {
      const current = videoRef.current;
      if (!current || current.kind === "channel") return;
      const watchedSeconds = Math.floor(player.getCurrentTime() || 0);
      const durationSeconds = Math.floor(player.getDuration() || 0) || null;
      const youtubeId = player.getVideoData()?.video_id ?? playId;
      try {
        const data = await api<{ video: Video; items: VideoItem[] }>(`/api/videos/${current.id}/watch`, {
          method: "POST",
          body: JSON.stringify({ watchedSeconds, durationSeconds, youtubeId }),
        });
        if (cancelled) return;
        setVideo(data.video);
        setItems(data.items);
      } catch {
        if (!cancelled) setError("Could not save watch progress.");
      }
    }

    void loadYoutubeApi()
      .then((api) => {
        if (cancelled) return;
        playerRef.current = new api.Player(mount, {
          videoId: playId,
          playerVars: {
            start: startAt,
            rel: 0,
            modestbranding: 1,
            origin: window.location.origin,
            enablejsapi: 1,
          },
          events: {
            onReady: (event) => {
              void save(event.target);
              let tries = 0;
              const waitForLength = window.setInterval(() => {
                tries += 1;
                const player = playerRef.current;
                if (!player || player.getDuration() > 0 || tries > 15) {
                  window.clearInterval(waitForLength);
                  if (player) void save(player);
                }
              }, 400);
              timer = window.setInterval(() => {
                const player = playerRef.current;
                if (!player) return;
                void save(player);
              }, 4000);
            },
            onStateChange: (event) => {
              if (
                event.data === api.PlayerState.PAUSED ||
                event.data === api.PlayerState.ENDED ||
                event.data === api.PlayerState.PLAYING
              ) {
                void save(event.target);
              }
            },
          },
        });
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [video?.id, video?.kind, video?.youtubeId, currentItem?.youtubeId]);

  if (error && !video) return <p className="banner danger">{error}</p>;
  if (!video) return <p>Loading video…</p>;
  if (video.kind === "channel") {
    return (
      <p>
        A channel is followed through its attached videos. <Link to={`/videos/${video.id}`}>Open the channel</Link>
      </p>
    );
  }
  if (video.kind === "playlist" && items.length === 0) {
    return (
      <p>
        This playlist has no videos stored yet. <Link to={`/videos/${video.id}`}>Open the playlist</Link>
      </p>
    );
  }

  const watched = video.kind === "playlist" ? (currentItem?.watchedSeconds ?? 0) : video.watchedSeconds;
  const duration = video.kind === "playlist" ? currentItem?.durationSeconds : video.durationSeconds;
  const label =
    duration && duration > 0
      ? `${formatWatchTime(watched)} / ${formatWatchTime(duration)}`
      : watched > 0
        ? formatWatchTime(watched)
        : "Not started";
  const playlistLabel =
    video.durationSeconds && video.durationSeconds > 0
      ? `${formatWatchTime(video.watchedSeconds)} / ${formatWatchTime(video.durationSeconds)}`
      : null;

  return (
    <div className="reader-page video-watch">
      <header className="reader-toolbar">
        <Link to={video.kind === "playlist" ? `/videos/${video.id}` : video.parentId ? `/videos/${video.parentId}` : "/videos"}>
          {video.title}
        </Link>
        <span className="muted">
          {video.kind === "playlist" ? currentItem?.title ?? "Playlist video" : "Video"} · furthest second watched
        </span>
        <span>{label}</span>
        {video.kind === "playlist" && playlistLabel && <span className="muted">Playlist {playlistLabel}</span>}
        <a
          className="btn"
          href={
            video.kind === "playlist" && currentItem
              ? `https://www.youtube.com/watch?v=${currentItem.youtubeId}&list=${video.youtubeId}`
              : video.url
          }
          target="_blank"
          rel="noreferrer"
        >
          Open on YouTube
        </a>
        {video.status === "completed" && <span className="banner good">Finished</span>}
      </header>
      {error && <p className="banner danger">{error}</p>}
      <div className="video-stage" ref={hostRef} />
      {video.kind === "playlist" && (
        <ul className="lesson-list">
          {items.map((item) => (
            <li key={item.id}>
              <Link to={`/videos/${video.id}/watch?item=${item.youtubeId}`}>{item.title}</Link>
              <span className="muted">
                {item.durationSeconds
                  ? `${formatWatchTime(item.watchedSeconds)} / ${formatWatchTime(item.durationSeconds)}`
                  : formatWatchTime(item.watchedSeconds)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
