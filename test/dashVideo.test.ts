import { load } from "cheerio";
import { handleDashVideo } from "../handlers/dashVideo";
import { loadFixture, loadXmlFixture } from "./utils";
import {
  downloadDashAsset,
  fetchXml,
  mergeVideoAndAudio,
  resolveDownloadPath,
} from "../helpers";

jest.mock("../helpers", () => {
  const actual = jest.requireActual("../helpers");
  return {
    ...actual,
    fetchXml: jest.fn(),
    downloadDashAsset: jest.fn(),
    mergeVideoAndAudio: jest.fn().mockResolvedValue(undefined),
    resolveDownloadPath: jest.fn(),
  };
});

describe("handleDashVideo", () => {
  const postId = "1nrnmr5";
  const downloadDir = "mock-download";
  const mpdUrl = "https://v.redd.it/30hxn4ktdnrf1/DASHPlaylist.mpd?a=...";
  const basePrefix = "https://v.redd.it/30hxn4ktdnrf1/";

  const fetchXmlMock = fetchXml as jest.MockedFunction<typeof fetchXml>;
  const downloadDashAssetMock = downloadDashAsset as jest.MockedFunction<
    typeof downloadDashAsset
  >;
  const mergeVideoAndAudioMock = mergeVideoAndAudio as jest.MockedFunction<
    typeof mergeVideoAndAudio
  >;
  const resolveDownloadPathMock = resolveDownloadPath as jest.MockedFunction<
    typeof resolveDownloadPath
  >;

  beforeEach(() => {
    fetchXmlMock.mockReset();
    downloadDashAssetMock.mockReset();
    mergeVideoAndAudioMock.mockClear();
    resolveDownloadPathMock.mockReset();
  });

  it("downloads best video and audio and merges them", async () => {
    const html = await loadFixture("video.html");
    const $ = load(html);
    const mpdXml = await loadXmlFixture("video.mpd");

    fetchXmlMock.mockResolvedValue(mpdXml);
    downloadDashAssetMock.mockImplementation(async (url, baseName) =>
      Promise.resolve(`${downloadDir}/${baseName}`)
    );
    resolveDownloadPathMock.mockImplementation(async (filename, dir) =>
      Promise.resolve(`${dir}/${filename}`)
    );

    const handled = await handleDashVideo($, postId, downloadDir);

    expect(handled).toBe(true);
    expect(fetchXmlMock).toHaveBeenCalledTimes(1);
    expect(fetchXmlMock).toHaveBeenCalledWith(expect.stringContaining("DASHPlaylist.mpd"));

    const expectedVideoUrl = `${basePrefix}DASH_720.mp4`;
    const expectedAudioUrl = `${basePrefix}DASH_AUDIO_128.mp4`;

    expect(downloadDashAssetMock).toHaveBeenCalledTimes(2);
    expect(downloadDashAssetMock).toHaveBeenCalledWith(
      expectedVideoUrl,
      `${postId}-video`,
      downloadDir
    );
    expect(downloadDashAssetMock).toHaveBeenCalledWith(
      expectedAudioUrl,
      `${postId}-audio`,
      downloadDir
    );

    expect(resolveDownloadPathMock).toHaveBeenCalledWith(`${postId}.mp4`, downloadDir);
    expect(mergeVideoAndAudioMock).toHaveBeenCalledWith(
      `${downloadDir}/${postId}-video`,
      `${downloadDir}/${postId}-audio`,
      `${downloadDir}/${postId}.mp4`
    );
  });

  it("returns false when no matching video element is found", async () => {
    const $ = load("<div></div>");
    const handled = await handleDashVideo($, postId, downloadDir);

    expect(handled).toBe(false);
    expect(fetchXmlMock).not.toHaveBeenCalled();
    expect(downloadDashAssetMock).not.toHaveBeenCalled();
    expect(mergeVideoAndAudioMock).not.toHaveBeenCalled();
  });
});
