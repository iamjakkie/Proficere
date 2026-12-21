import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { Video, VideoItem } from "@progress-island/shared";
import { formatWatchTime } from "@progress-island/shared";
import { api } from "../api";

type Player = {
  destroy: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getVideoData: () => { video_id?: string; title?: string };
  getPlaylist: () => string[] | null;
  getPlaylistIndex: () => number;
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
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<Player | null>(null);
  const [video, setVideo] = useState<Video | null>(null);
  const [items, setItems] = useState<VideoItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const itemsRef = useRef<VideoItem[]>([]);
  const videoRef = useRef<Video | null>(null);

  itemsRef.current = items;
  videoRef.current = video;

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
    let cancelled = false;
    let timer = 0;
    const host = hostRef.current;
    host.replaceChildren();
    const mount = document.createElement("div");
    host.appendChild(mount);

    async function save(player: Player) {
      const current = videoRef.current;
      if (!current || current.kind === "channel") return;
      const watchedSeconds = Math.floor(player.getCurrentTime() || 0);
      const durationSeconds = Math.floor(player.getDuration() || 0) || null;
      const youtubeId = player.getVideoData()?.video_id ?? current.youtubeId;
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

    async function syncPlaylist(player: Player) {
      const current = videoRef.current;
      if (!current || current.kind !== "playlist") return;
      const ids = player.getPlaylist() ?? [];
      if (!ids.length) return;
      const known = new Map(itemsRef.current.map((item) => [item.youtubeId, item]));
      const next = ids.map((youtubeId, index) => {
        const existing = known.get(youtubeId);
        const playing = player.getVideoData();
        const title =
          existing?.title ||
          (playing?.video_id === youtubeId ? playing.title?.trim() : "") ||
          "";
        return {
          youtubeId,
          title,
          durationSeconds:
            playing?.video_id === youtubeId ? Math.floor(player.getDuration() || 0) || existing?.durationSeconds || null : existing?.durationSeconds ?? null,
          index,
        };
      });
      if (!next.length) return;
      try {
        const data = await api<{ video: Video; items: VideoItem[] }>(`/api/videos/${current.id}/items`, {
          method: "POST",
          body: JSON.stringify({
            items: next.map((item) => ({
              youtubeId: item.youtubeId,
              title: item.title,
              durationSeconds: item.durationSeconds,
            })),
          }),
        });
        if (cancelled) return;
        setVideo(data.video);
        setItems(data.items);
      } catch (err) {
        if (!cancelled) setError((err as Error).message);
      }
    }

    void loadYoutubeApi()
      .then((api) => {
        if (cancelled) return;
        const start = video.kind === "video" ? video.watchedSeconds : 0;
        playerRef.current = new api.Player(mount, {
          videoId: video.kind === "video" ? video.youtubeId : undefined,
          playerVars: {
            ...(video.kind === "playlist" ? { listType: "playlist", list: video.youtubeId } : {}),
            start,
            rel: 0,
            modestbranding: 1,
            origin: window.location.origin,
            enablejsapi: 1,
          },
          events: {
            onReady: (event) => {
              void syncPlaylist(event.target);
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
                void syncPlaylist(player);
              }, 4000);
            },
            onStateChange: (event) => {
              if (
                event.data === api.PlayerState.PAUSED ||
                event.data === api.PlayerState.ENDED ||
                event.data === api.PlayerState.PLAYING
              ) {
                void save(event.target);
                void syncPlaylist(event.target);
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
  }, [video?.id, video?.kind, video?.youtubeId]);

  if (error && !video) return <p className="banner danger">{error}</p>;
  if (!video) return <p>Loading video…</p>;
  if (video.kind === "channel") {
    return (
      <p>
        A channel is followed through its attached videos. <Link to={`/videos/${video.id}`}>Open the channel</Link>
      </p>
    );
  }

  const duration = video.durationSeconds;
  const label =
    duration && duration > 0
      ? `${formatWatchTime(video.watchedSeconds)} / ${formatWatchTime(duration)}`
      : video.watchedSeconds > 0
        ? formatWatchTime(video.watchedSeconds)
        : "Not started";

  return (
    <div className="reader-page video-watch">
      <header className="reader-toolbar">
        <Link to={video.parentId ? `/videos/${video.parentId}` : "/videos"}>{video.title}</Link>
        <span className="muted">{video.kind === "playlist" ? "Playlist" : "Video"} · furthest second watched</span>
        <span>{label}</span>
        <a className="btn" href={video.url} target="_blank" rel="noreferrer">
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
              <span>{item.title}</span>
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
