#!/usr/bin/env ts-node

/**
 * download-reddit-media.ts
 *
 * Usage:
 *   ts-node download-reddit-media.ts "https://www.reddit.com/r/<sub>/comments/<postId>/..."
 */

import * as process from "node:process";
import { load } from "cheerio";
import {
  DEFAULT_DOWNLOAD_DIR,
  fetchText,
  toOldReddit,
  validateRedditUrl,
} from "./helpers";
import { handleDashVideo } from "./handlers/dashVideo";
import { handleGallery } from "./handlers/gallery";
import { handleSingleImage } from "./handlers/singleImage";

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error(
      "Usage: ts-node download-reddit-media.ts <reddit post URL> [download directory | --output-dir <path>]"
    );
    process.exit(1);
  }

  let input: string | null = null;
  let downloadDir = DEFAULT_DOWNLOAD_DIR;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--output-dir" || arg === "--output") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        console.error("Missing value for --output-dir option.");
        process.exit(1);
      }
      downloadDir = next;
      i++;
      continue;
    }
    if (arg.startsWith("--output-dir=") || arg.startsWith("--output=")) {
      const value = arg.split("=", 2)[1];
      if (!value) {
        console.error("Missing value for --output-dir option.");
        process.exit(1);
      }
      downloadDir = value;
      continue;
    }
    if (input === null) {
      input = arg;
    } else {
      downloadDir = arg;
    }
  }

  if (!input) {
    console.error("Reddit post URL is required.");
    process.exit(1);
  }

  const v = validateRedditUrl(input);
  if (!v.ok) {
    console.error(`Invalid Reddit URL: ${v.reason}`);
    process.exit(1);
  }

  const postId = v.postId;
  if (!downloadDir) {
    downloadDir = DEFAULT_DOWNLOAD_DIR;
  }
  const oldUrl = toOldReddit(v.url);
  console.log(`Fetching: ${oldUrl.toString()}`);

  console.log(`Saving media to directory: ${downloadDir}`);

  const html = await fetchText(oldUrl.toString());
  const $ = load(html);

  if (await handleGallery($, postId, downloadDir)) return;
  if (await handleDashVideo($, postId, downloadDir)) return;

  await handleSingleImage($, postId, downloadDir);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
