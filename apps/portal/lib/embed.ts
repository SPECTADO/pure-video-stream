/** Fills the iframe's container width and derives height from CSS
 * `aspect-ratio` (supported in every evergreen browser) instead of hardcoded
 * pixel width/height attributes, so the embed resizes correctly wherever
 * it's dropped in. */
export function buildEmbedSnippet(embedUrl: string, aspectRatio: string): string {
  return `<iframe src="${embedUrl}" style="width:100%;aspect-ratio:${aspectRatio};border:0;" allowfullscreen></iframe>`;
}

export function aspectRatioFromRenditions(renditions: { width: number | null; height: number | null }[]): string {
  const withDims = renditions.find((r) => r.width && r.height);
  return withDims ? `${withDims.width}/${withDims.height}` : "16/9";
}
