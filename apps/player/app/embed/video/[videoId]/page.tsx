"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { EmbedManifestResponse } from "@spectado/types";
import { ApiError, fetchManifest } from "../../../../lib/api";
import HlsPlayer from "../../../../components/HlsPlayer";

export default function VideoEmbedPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [manifest, setManifest] = useState<EmbedManifestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError("Missing embed token");
      return;
    }
    fetchManifest<EmbedManifestResponse>(token)
      .then(setManifest)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load video"));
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

  const item = manifest.items[0];

  return (
    <div className="player-shell">
      <div className="player-main">
        <HlsPlayer src={item.masterPlaylistUrl} poster={item.thumbnailUrl} autoPlay />
      </div>
    </div>
  );
}
