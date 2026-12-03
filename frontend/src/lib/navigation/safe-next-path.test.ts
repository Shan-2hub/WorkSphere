import { describe, expect, it } from "vitest";
import { getSafeNextPath } from "./safe-next-path";

describe("getSafeNextPath", () => {
  it("preserves safe internal paths with their query and fragment", () => {
    expect(
      getSafeNextPath("/invitations/accept?token=abc#details"),
    ).toBe("/invitations/accept?token=abc#details");
  });

  it.each(["https://example.com", "//example.com/path", null])(
    "falls back for unsafe or absent destinations (%s)",
    (candidate) => {
      expect(getSafeNextPath(candidate)).toBe("/dashboard");
    },
  );
});
