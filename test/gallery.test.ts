import { load } from "cheerio";
import { handleGallery } from "../handlers/gallery";
import { loadFixture } from "./utils";
import { downloadOneImage } from "../helpers";

jest.mock("../helpers", () => {
  const actual = jest.requireActual("../helpers");
  return {
    ...actual,
    downloadOneImage: jest.fn().mockResolvedValue("/mock/path"),
  };
});

describe("handleGallery", () => {
const postId = "1nrrstp";
const downloadDir = "mock-download";
const downloadOneImageMock = downloadOneImage as jest.MockedFunction<
  typeof downloadOneImage
>;

beforeEach(() => {
  downloadOneImageMock.mockClear();
});

  it("invokes downloadOneImage for each unique gallery thumbnail", async () => {
    const html = await loadFixture("gallery.html");
    const $ = load(html);

    const uniqueSrcs: string[] = [];
    const seen = new Set<string>();
    $(".media-gallery")
      .first()
      .find(".gallery-item-thumbnail-link img")
      .each((_, el) => {
        const src = $(el).attr("src");
        if (src && !seen.has(src)) {
          seen.add(src);
          uniqueSrcs.push(src);
        }
      });

    const handled = await handleGallery($, postId, downloadDir);
    expect(handled).toBe(true);
    expect(downloadOneImageMock).toHaveBeenCalledTimes(uniqueSrcs.length);

    uniqueSrcs.forEach((src, index) => {
      expect(downloadOneImageMock).toHaveBeenCalledWith(
        src,
        postId,
        index,
        downloadDir
      );
    });
  });
});
