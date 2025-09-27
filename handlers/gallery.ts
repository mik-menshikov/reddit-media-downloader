import type { CheerioAPI } from "cheerio";
import { downloadOneImage, normalizeSrc } from "../helpers";

export async function handleGallery(
  $: CheerioAPI,
  postId: string,
  downloadDir: string
): Promise<boolean> {
  const gallery = $(".media-gallery").first();
  if (!gallery.length) return false;

  const thumbs = gallery.find(".gallery-item-thumbnail-link");
  if (!thumbs.length) {
    throw new Error(
      'Found ".media-gallery" but no ".gallery-item-thumbnail-link" elements.'
    );
  }

  const srcs: string[] = [];
  thumbs.each((_, el) => {
    const img = $(el).find("img").first();
    if (img.length) {
      const candidate =
        normalizeSrc(img.attr("src") ?? img.attr("data-src") ?? null) ?? "";
      if (candidate) srcs.push(candidate);
    }
  });

  const unique = Array.from(new Set(srcs)).filter(Boolean);
  if (unique.length === 0) {
    throw new Error(
      'Gallery detected, but no usable image src/data-src found inside ".gallery-item-thumbnail-link img".'
    );
  }

  console.log(`Found ${unique.length} image(s) in gallery. Downloading...`);
  let success = 0;
  for (let i = 0; i < unique.length; i++) {
    const url = unique[i];
    try {
      const saved = await downloadOneImage(url, postId, i, downloadDir);
      console.log(`✓ Saved: ${saved}`);
      success++;
    } catch (e) {
      console.error(`✗ Failed [${i + 1}/${unique.length}] -> ${url}`);
      console.error(e instanceof Error ? e.message : e);
    }
  }

  if (success === 0) {
    throw new Error("No images were saved.");
  }

  console.log(`Done. Saved ${success}/${unique.length} image(s).`);
  return true;
}
