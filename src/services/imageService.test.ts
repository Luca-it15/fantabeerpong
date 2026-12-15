import { describe, expect, it } from "vitest";
import { validateImageFile } from "./imageService";

function fakeFile(type: string, size: number) {
  return { type, size } as File;
}

describe("validateImageFile", () => {
  it("accepts jpeg, png and webp up to 5 MB", () => {
    expect(validateImageFile(fakeFile("image/jpeg", 1024))).toBeNull();
    expect(validateImageFile(fakeFile("image/png", 5 * 1024 * 1024))).toBeNull();
    expect(validateImageFile(fakeFile("image/webp", 2048))).toBeNull();
  });

  it("rejects unsupported formats and oversized files", () => {
    expect(validateImageFile(fakeFile("image/gif", 1024))).toBe("image/unsupported-format");
    expect(validateImageFile(fakeFile("image/jpeg", 5 * 1024 * 1024 + 1))).toBe("image/too-large");
  });
});
