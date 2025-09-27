import type { CheerioAPI } from "cheerio";
import { downloadOneImage, normalizeSrc } from "../helpers";

export async function handleSingleImage(
  $: CheerioAPI,
  postId: string,
  downloadDir: string
): Promise<void> {
  const media = $(".media-preview-content").first();
  if (!media.length) {
    throw new Error(
      'Could not find ".media-gallery", or video player, or "media-preview-content".'
    );
  }

  const img = media.find("img.preview").first();
  if (!img.length) {
    throw new Error(
      'Could not find <img class="preview"> inside the media container.'
    );
  }

  const src = normalizeSrc(img.attr("src") ?? img.attr("data-src") ?? null);
  if (!src) {
    throw new Error("Preview image src not found (src/data-src missing).");
  }

  console.log(`Downloading image: ${src}`);
  try {
    const saved = await downloadOneImage(src, postId, undefined, downloadDir);
    console.log(`Saved: ${saved}`);
  } catch (err: unknown) {
    throw new Error(
      `Failed to download preview image: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
}
