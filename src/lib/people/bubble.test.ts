import { describe, expect, it } from "vitest";
import { BUBBLE_MAX, bubbleLife, cleanForBubble } from "./bubble";

describe("cleanForBubble", () => {
  it("flattens whitespace", () => {
    expect(cleanForBubble("  hello\n\n  there\t friend ")).toBe("hello there friend");
  });

  it("shortens long text at a word with an ellipsis", () => {
    const long = "word ".repeat(80);
    const out = cleanForBubble(long);
    expect(out.length).toBeLessThanOrEqual(BUBBLE_MAX);
    expect(out.endsWith("…")).toBe(true);
    expect(out.endsWith(" …")).toBe(false);
  });

  it("cuts one very long word too", () => {
    expect(cleanForBubble("a".repeat(500)).length).toBe(BUBBLE_MAX);
  });
});

describe("bubbleLife", () => {
  it("stays between 4.5 and 14 seconds", () => {
    expect(bubbleLife("hi")).toBe(4.5);
    expect(bubbleLife("x".repeat(1000))).toBe(14);
    expect(bubbleLife("x".repeat(60))).toBeGreaterThan(4.5);
  });
});
