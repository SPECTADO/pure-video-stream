"use client";

import { useEffect, useRef } from "react";
import Hls from "hls.js";

/** Always uses hls.js, even in Safari (which has native HLS) — this
 * sidesteps Safari's native player bypassing the query-string embed token on
 * its own sub-requests for variant playlists/segments (see plan). */
export default function HlsPlayer({ src, poster }: { src: string; poster?: string | null }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (Hls.isSupported()) {
      const hls = new Hls();
      hls.loadSource(src);
      hls.attachMedia(video);
      return () => hls.destroy();
    }
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
    }
  }, [src]);

  return <video ref={videoRef} controls poster={poster ?? undefined} style={{ width: "100%", background: "#000", borderRadius: 8 }} />;
}
