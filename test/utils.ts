import { readFile } from "node:fs/promises";
import * as path from "node:path";

export function fixturePathIn(subdir: string, filename: string): string {
  return path.join(__dirname, subdir, filename);
}

export function fixturePath(filename: string): string {
  return fixturePathIn("test_html", filename);
}

export async function loadFixture(filename: string): Promise<string> {
  return readFile(fixturePath(filename), "utf8");
}

export async function loadXmlFixture(filename: string): Promise<string> {
  return readFile(fixturePathIn("test_xml", filename), "utf8");
}
