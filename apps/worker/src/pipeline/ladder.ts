import { RENDITION_LADDER, type RenditionQuality } from "@spectado/types";

export interface ResolvedRendition {
  quality: RenditionQuality;
  /** Target size along the short edge (height for landscape/square, width
   * for portrait) — matches how the ladder rule is defined. */
  targetShortEdge: number;
  isPortrait: boolean;
  /** Approximate output width/height for DB display purposes only — the
   * real encoded dimensions come from ffmpeg's own `-2` auto-scaling and are
   * what actually ends up in the HLS playlist's RESOLUTION attribute. */
  approxWidth: number;
  approxHeight: number;
  videoBitrateKbps: number;
  maxrateKbps: number;
  bufsizeKbps: number;
  audioBitrateKbps: number;
  isFallback: boolean;
}

const LADDER_ORDER: RenditionQuality[] = ["P360", "P720", "P1080", "P2160"];

function evenRound(n: number): number {
  const r = Math.round(n);
  return r % 2 === 0 ? r : r - 1;
}

/** No-upscale rule: only include a rung whose target size is at or below the
 * source's short edge (height for landscape/square, width for portrait —
 * ffmpeg's default autorotate already bakes phone-camera rotation into the
 * decoded frame, so `effectiveWidth`/`effectiveHeight` here should already be
 * in display orientation). If the source is below even the lowest rung
 * (e.g. 240p), produce exactly one fallback rendition at native resolution
 * instead of zero. */
export function resolveRenditions(effectiveWidth: number, effectiveHeight: number): ResolvedRendition[] {
  const isPortrait = effectiveHeight > effectiveWidth;
  const shortEdge = isPortrait ? effectiveWidth : effectiveHeight;
  const longEdge = isPortrait ? effectiveHeight : effectiveWidth;
  const aspect = longEdge / shortEdge;

  const qualifying = LADDER_ORDER.filter((q) => RENDITION_LADDER[q].height <= shortEdge);

  const toResolved = (quality: RenditionQuality, targetShortEdge: number, isFallback: boolean): ResolvedRendition => {
    const rung = RENDITION_LADDER[quality];
    const approxLong = evenRound(targetShortEdge * aspect);
    return {
      quality,
      targetShortEdge,
      isPortrait,
      approxWidth: isPortrait ? targetShortEdge : approxLong,
      approxHeight: isPortrait ? approxLong : targetShortEdge,
      videoBitrateKbps: isFallback ? Math.max(400, Math.round(rung.videoBitrateKbps * (targetShortEdge / rung.height))) : rung.videoBitrateKbps,
      maxrateKbps: isFallback ? Math.max(428, Math.round(rung.maxrateKbps * (targetShortEdge / rung.height))) : rung.maxrateKbps,
      bufsizeKbps: isFallback ? Math.max(800, Math.round(rung.bufsizeKbps * (targetShortEdge / rung.height))) : rung.bufsizeKbps,
      audioBitrateKbps: rung.audioBitrateKbps,
      isFallback,
    };
  };

  if (qualifying.length > 0) {
    return qualifying.map((q) => toResolved(q, RENDITION_LADDER[q].height, false));
  }

  return [toResolved("P360", evenRound(shortEdge), true)];
}
