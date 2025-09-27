import { load, type CheerioAPI } from "cheerio";
import {
  downloadDashAsset,
  extractVideoIdFromPreviewUrl,
  fetchXml,
  mergeVideoAndAudio,
  normalizeSrc,
  resolveDownloadPath,
} from "../helpers";

type VideoRep = {
  id: string;
  height: number;
  width: number;
  BaseURL: string;
  mimeType: string;
};

type AudioRep = {
  id: string;
  audioSamplingRate: number;
  BaseURL: string;
};

export async function handleDashVideo(
  $: CheerioAPI,
  postId: string,
  downloadDir: string
): Promise<boolean> {
  const videoRoot = $('[data-mpd-url][data-is-gif="false"]').first();
  if (!videoRoot.length) return false;

  const seekPreviewUrlRaw = videoRoot.attr("data-seek-preview-url") || "";
  const mpdUrlRaw = videoRoot.attr("data-mpd-url") || "";

  if (!seekPreviewUrlRaw) {
    throw new Error('Video element found but "data-seek-preview-url" is missing.');
  }
  if (!mpdUrlRaw) {
    throw new Error('Video element found but "data-mpd-url" is missing.');
  }

  const seekPreviewUrl = normalizeSrc(seekPreviewUrlRaw);
  const mpdUrl = normalizeSrc(mpdUrlRaw);
  if (!seekPreviewUrl) {
    throw new Error('Invalid "data-seek-preview-url" value.');
  }
  if (!mpdUrl) {
    throw new Error('Invalid "data-mpd-url" value.');
  }

  const videoId = extractVideoIdFromPreviewUrl(seekPreviewUrl);
  console.log(`Detected videoId: ${videoId}`);

  const mpdXml = await fetchXml(mpdUrl);
  const $$ = load(mpdXml, { xmlMode: true });

  const videos: VideoRep[] = [];
  const audios: AudioRep[] = [];

  $$('AdaptationSet[contentType="video"] > Representation').each((_, el) => {
    const rep = $$(el);
    const id = String(rep.attr("id") ?? "");
    const height = Number(rep.attr("height") ?? "0");
    const width = Number(rep.attr("width") ?? "0");
    const mimeType = String(rep.attr("mimeType") ?? "");
    const baseUrl = rep.find("BaseURL").first().text().trim();
    if (id && baseUrl) {
      videos.push({ id, height, width, BaseURL: baseUrl, mimeType });
    }
  });

  $$('AdaptationSet[contentType="audio"] > Representation').each((_, el) => {
    const rep = $$(el);
    const id = String(rep.attr("id") ?? "");
    const audioSamplingRate = Number(rep.attr("audioSamplingRate") ?? "0");
    const baseUrl = rep.find("BaseURL").first().text().trim();
    if (id && baseUrl) {
      audios.push({ id, audioSamplingRate, BaseURL: baseUrl });
    }
  });

  if (videos.length === 0 && audios.length === 0) {
    throw new Error("No video/audio representations found in MPD.");
  }

  console.log("\nVideo representations:");
  videos.forEach((vrep) => {
    console.log(
      `  id=${vrep.id} ${vrep.width}x${vrep.height} mime=${vrep.mimeType} BaseURL=${vrep.BaseURL}`
    );
  });

  console.log("\nAudio representations:");
  audios.forEach((arep) => {
    console.log(
      `  id=${arep.id} rate=${arep.audioSamplingRate} BaseURL=${arep.BaseURL}`
    );
  });

  const basePrefix = `https://v.redd.it/${videoId}/`;

  const videoUrls = videos.map((vrep) => basePrefix + vrep.BaseURL);
  const audioUrls = audios.map((arep) => basePrefix + arep.BaseURL);

  console.log("\nGenerated VIDEO URLs:");
  videoUrls.forEach((u) => console.log("  " + u));

  console.log("\nGenerated AUDIO URLs:");
  audioUrls.forEach((u) => console.log("  " + u));

  const bestVideo = videos.reduce<VideoRep | null>((best, current) => {
    if (!best) return current;
    if (current.height > best.height) return current;
    if (current.height === best.height && current.width > best.width) return current;
    return best;
  }, null);

  const bestAudio = audios.reduce<AudioRep | null>((best, current) => {
    if (!best) return current;
    if (current.audioSamplingRate > best.audioSamplingRate) return current;
    return best;
  }, null);

  let savedVideoPath: string | null = null;
  if (bestVideo) {
    const videoUrl = basePrefix + bestVideo.BaseURL;
    try {
      console.log(
        `\nDownloading best video (${bestVideo.width}x${bestVideo.height}): ${videoUrl}`
      );
      savedVideoPath = await downloadDashAsset(
        videoUrl,
        `${postId}-video`,
        downloadDir
      );
      console.log(`Saved video: ${savedVideoPath}`);
    } catch (e) {
      throw new Error(
        `Failed to download best video: ${
          e instanceof Error ? e.message : String(e)
        }`
      );
    }
  } else {
    console.warn("No video representation available to download.");
  }

  let savedAudioPath: string | null = null;
  if (bestAudio) {
    const audioUrl = basePrefix + bestAudio.BaseURL;
    try {
      console.log(
        `\nDownloading best audio (rate ${bestAudio.audioSamplingRate}): ${audioUrl}`
      );
      savedAudioPath = await downloadDashAsset(
        audioUrl,
        `${postId}-audio`,
        downloadDir
      );
      console.log(`Saved audio: ${savedAudioPath}`);
    } catch (e) {
      throw new Error(
        `Failed to download best audio: ${
          e instanceof Error ? e.message : String(e)
        }`
      );
    }
  } else {
    console.warn("No audio representation available to download.");
  }

  if (savedVideoPath && savedAudioPath) {
    const mergedOutputPath = await resolveDownloadPath(
      `${postId}.mp4`,
      downloadDir
    );
    try {
      console.log(`\nMerging using ffmpeg -> ${mergedOutputPath}`);
      await mergeVideoAndAudio(savedVideoPath, savedAudioPath, mergedOutputPath);
      console.log(`Created merged file: ${mergedOutputPath}`);
    } catch (e) {
      throw new Error(
        `Failed to merge video and audio with ffmpeg: ${
          e instanceof Error ? e.message : String(e)
        }`
      );
    }
  } else {
    console.warn("Skipping merge because either video or audio is missing.");
  }

  return true;
}
