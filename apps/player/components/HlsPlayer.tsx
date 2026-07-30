"use client";

import { useEffect, useRef } from "react";
import Hls from "hls.js";

/** Always uses hls.js, even in Safari (which has native HLS) — this
 * sidesteps Safari's native player bypassing the query-string embed token on
 * its own sub-requests for variant playlists/segments (see plan). */
export default function HlsPlayer({ src, poster, autoPlay }: { src: string; poster?: string | null; autoPlay?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (Hls.isSupported()) {
      const hls = new Hls();
      hls.loadSource(src);
      hls.attachMedia(video);
      if (autoPlay) {
        hls.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => undefined));
      }
      return () => hls.destroy();
    }
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
      if (autoPlay) video.play().catch(() => undefined);
    }
  }, [src, autoPlay]);

  return (
    <video
      ref={videoRef}
      controls
      poster={poster ?? undefined}
      style={{ width: "100%", height: "100%", background: "#000" }}
    />
  );
}
