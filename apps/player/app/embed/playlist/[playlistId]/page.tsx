"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { EmbedManifestResponse } from "@spectado/types";
import { ApiError, fetchManifest } from "../../../../lib/api";
import HlsPlayer from "../../../../components/HlsPlayer";

function formatDuration(seconds: number | null): string {
  if (seconds === null) return "";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function PlaylistEmbedPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [manifest, setManifest] = useState<EmbedManifestResponse | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError("Missing embed token");
      return;
    }
    fetchManifest<EmbedManifestResponse>(token)
      .then(setManifest)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load playlist"));
  }, [token]);

  if (error) {
    return (
      <div className="player-shell">
        <div className="player-main">
          <p className="state-message">{error}</p>
        </div>
      </div>
    );
  }

  if (!manifest) {
    return (
      <div className="player-shell">
        <div className="player-main">
          <p className="state-message">Loading...</p>
        </div>
      </div>
    );
  }

  const active = manifest.items[activeIndex] ?? manifest.items[0];

  return (
    <div className="player-shell">
      <div className="player-main">
        <HlsPlayer key={active.videoId} src={active.masterPlaylistUrl} poster={active.thumbnailUrl} autoPlay />
      </div>
      <div className="player-queue">
        {manifest.items.map((item, index) => (
          <div
            key={item.videoId}
            className={`queue-item${index === activeIndex ? " active" : ""}`}
            onClick={() => setActiveIndex(index)}
          >
            <div>{item.title}</div>
            <div className="duration">{formatDuration(item.durationSeconds)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
