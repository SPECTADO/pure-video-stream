import { RENDITION_FOLDER_NAME } from "@spectado/types";
import type { ResolvedRendition } from "./ladder";

/** References only the renditions actually generated (the no-upscale rule
 * already trimmed the list before this is called), so a low-resolution
 * source never advertises quality levels it doesn't have. */
export function buildMasterPlaylist(renditions: ResolvedRendition[]): string {
  const lines = ["#EXTM3U"];
  for (const r of renditions) {
    const bandwidth = (r.videoBitrateKbps + r.audioBitrateKbps) * 1000;
    lines.push(`#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth},RESOLUTION=${r.approxWidth}x${r.approxHeight}`);
    lines.push(`${RENDITION_FOLDER_NAME[r.quality]}/playlist.m3u8`);
  }
  return lines.join("\n") + "\n";
}
