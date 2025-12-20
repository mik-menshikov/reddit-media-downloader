import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as process from "node:process";
import { spawn } from "node:child_process";

type ValidationResult =
  | { ok: true; url: URL; subreddit: string; postId: string }
  | { ok: false; reason: string };

export const DEFAULT_DOWNLOAD_DIR = "download";

export function validateRedditUrl(input: string): ValidationResult {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return { ok: false, reason: "Input is not a valid URL." };
  }
  if (url.protocol !== "https:") {
    return { ok: false, reason: "URL must use https:// protocol." };
  }
  if (url.hostname !== "www.reddit.com") {
    return { ok: false, reason: 'Host must be "www.reddit.com".' };
  }

  const parts = url.pathname.replace(/^\/|\/$/g, "").split("/");
  if (parts.length < 4 || parts[0] !== "r" || parts[2] !== "comments") {
    return {
      ok: false,
      reason:
        "Path must be /r/<subreddit>/comments/<postId>/ (additional segments are OK).",
    };
  }

  const subreddit = parts[1];
  const postId = parts[3];
  if (!subreddit || !postId) {
    return { ok: false, reason: "Subreddit or postId segment is missing." };
  }

  return { ok: true, url, subreddit, postId };
}

export function toOldReddit(u: URL): URL {
  const out = new URL(u.toString());
  out.hostname = "old.reddit.com";
  return out;
}

export function normalizeSrc(src?: string | null): string | null {
  if (!src) return null;
  if (src.startsWith("//")) return "https:" + src;
  return src;
}

export function inferFilenameFromUrl(srcUrl: URL, fallbackBase: string): string {
  const base = path.basename(srcUrl.pathname);
  if (base && base !== "/" && base !== "") return base;
  const extGuess =
    srcUrl.pathname.match(
      /\.(jpg|jpeg|png|gif|webp|bmp|tiff?|mp4|m4a)$/i
    )?.[0] || ".jpg";
  return `${fallbackBase}${
    extGuess.startsWith(".") ? extGuess : "." + extGuess
  }`;
}

async function ensureDownloadPath(
  filename: string,
  downloadDir: string
): Promise<string> {
  const dirPath = path.resolve(process.cwd(), downloadDir);
  await fs.mkdir(dirPath, { recursive: true });
  return path.join(dirPath, filename);
}

async function saveBufferToFile(
  buf: ArrayBuffer,
  filename: string,
  downloadDir: string
) {
  const filePath = await ensureDownloadPath(filename, downloadDir);
  await fs.writeFile(filePath, Buffer.from(buf));
  return filePath;
}

export async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "Cache-Control": "no-cache",
      Pragma: "no-cache",
      Referer: "https://old.reddit.com/",
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Site": "none",
      "Sec-Fetch-User": "?1",
      "Upgrade-Insecure-Requests": "1",
    },
    redirect: "follow",
  } as RequestInit);
  if (!res.ok) {
    throw new Error(`Failed to fetch HTML (${res.status} ${res.statusText})`);
  }
  return await res.text();
}

export async function fetchBinary(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      Accept: "*/*",
      Referer: "https://old.reddit.com/",
    },
    redirect: "follow",
  } as RequestInit);
  if (!res.ok) {
    throw new Error(
      `Failed to download (${res.status} ${res.statusText}) -> ${url}`
    );
  }
  return await res.arrayBuffer();
}

export async function fetchXml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      Accept: "application/dash+xml,application/xml,text/xml;q=0.9,*/*;q=0.8",
      Referer: "https://old.reddit.com/",
    },
    redirect: "follow",
  } as RequestInit);
  if (!res.ok) {
    throw new Error(`Failed to fetch MPD (${res.status} ${res.statusText})`);
  }
  return await res.text();
}

export async function resolveDownloadPath(
  filename: string,
  downloadDir: string = DEFAULT_DOWNLOAD_DIR
): Promise<string> {
  return await ensureDownloadPath(filename, downloadDir);
}

export async function downloadOneImage(
  src: string,
  baseName: string,
  index?: number,
  downloadDir: string = DEFAULT_DOWNLOAD_DIR
): Promise<string> {
  let filename: string;
  try {
    const srcUrl = new URL(src);
    const inferred = inferFilenameFromUrl(srcUrl, baseName);
    filename =
      typeof index === "number"
        ? `${baseName}-${String(index + 1).padStart(2, "0")}-${inferred}`
        : inferred;
  } catch {
    filename =
      typeof index === "number"
        ? `${baseName}-${String(index + 1).padStart(2, "0")}.jpg`
      : `${baseName}.jpg`;
  }

  const bin = await fetchBinary(src);
  return await saveBufferToFile(bin, filename, downloadDir);
}

export async function downloadDashAsset(
  src: string,
  baseName: string,
  downloadDir: string = DEFAULT_DOWNLOAD_DIR
): Promise<string> {
  let filename: string;
  try {
    const srcUrl = new URL(src);
    filename = inferFilenameFromUrl(srcUrl, baseName);
  } catch {
    filename = `${baseName}.mp4`;
  }

  const bin = await fetchBinary(src);
  return await saveBufferToFile(bin, filename, downloadDir);
}

export async function mergeVideoAndAudio(
  videoPath: string,
  audioPath: string,
  outputPath: string
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const ffmpeg = spawn(
      "ffmpeg",
      ["-y", "-i", videoPath, "-i", audioPath, "-c", "copy", outputPath],
      { stdio: "inherit" }
    );

    ffmpeg.on("error", (err) => {
      reject(err);
    });

    ffmpeg.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`ffmpeg exited with code ${code}`));
      }
    });
  });
}

export function extractVideoIdFromPreviewUrl(previewUrl: string): string {
  const u = new URL(previewUrl);
  const segs = u.pathname.replace(/^\/|\/$/g, "").split("/");
  if (segs.length >= 2) return segs[0];
  throw new Error("Could not extract videoId from data-seek-preview-url.");
}

export type { ValidationResult };
