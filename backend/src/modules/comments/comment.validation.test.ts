import { describe, expect, it } from "vitest";
import { createCommentSchema } from "./comment.validation";

describe("createCommentSchema", () => {
  it("accepts valid comment content", () => {
    expect(createCommentSchema.safeParse({ content: "Looks good!" }).success).toBe(true);
  });

  it("trims leading and trailing whitespace", () => {
    expect(createCommentSchema.parse({ content: "  Hello team!  " }).content).toBe("Hello team!");
  });

  it("rejects empty content", () => {
    expect(createCommentSchema.safeParse({ content: "" }).success).toBe(false);
  });

  it("rejects whitespace-only content", () => {
    expect(createCommentSchema.safeParse({ content: "   " }).success).toBe(false);
  });

  it("accepts content at the 2000-character maximum", () => {
    expect(createCommentSchema.safeParse({ content: "A".repeat(2000) }).success).toBe(true);
  });

  it("rejects content exceeding 2000 characters", () => {
    expect(createCommentSchema.safeParse({ content: "A".repeat(2001) }).success).toBe(false);
  });

  it("rejects non-string content", () => {
    expect(createCommentSchema.safeParse({ content: 123 }).success).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(
      createCommentSchema.safeParse({
        content: "Hello",
        extra: true,
      }).success,
    ).toBe(false);
  });
});
