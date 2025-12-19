import { load } from "cheerio";
import { handleSingleImage } from "../handlers/singleImage";
import { loadFixture } from "./utils";
import { downloadOneImage } from "../helpers";

jest.mock("../helpers", () => {
  const actual = jest.requireActual("../helpers");
  return {
    ...actual,
    downloadOneImage: jest.fn().mockResolvedValue("/mock/path"),
  };
});

describe("handleSingleImage", () => {
const postId = "1nruc7u";
const downloadDir = "mock-download";
const downloadOneImageMock = downloadOneImage as jest.MockedFunction<
  typeof downloadOneImage
>;

beforeEach(() => {
  downloadOneImageMock.mockClear();
});

  it("invokes downloadOneImage for the preview image", async () => {
    const html = await loadFixture("single_image.html");
    const $ = load(html);

    const previewSrc = $(".media-preview-content img.preview").first().attr("src");
    expect(previewSrc).toBeDefined();

    await handleSingleImage($, postId, downloadDir);

    expect(downloadOneImageMock).toHaveBeenCalledTimes(1);
    expect(downloadOneImageMock).toHaveBeenCalledWith(
      previewSrc,
      postId,
      undefined,
      downloadDir
    );
  });
});
