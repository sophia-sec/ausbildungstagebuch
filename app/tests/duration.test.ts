import { describe, expect, it } from "vitest";
import { formatDuration, parseDuration } from "@/lib/duration";

describe("parseDuration", () => {
  it.each([
    ["1 Std 30 Min", 1.5],
    ["45 Min", 0.75],
    ["2,5", 2.5],
    ["2.25", 2.25],
    ["2", 2],
    ["3 Std", 3],
    ["1h 15m", 1.25],
    ["", 0],
    ["abc", 0],
  ])("%s -> %d", (input, expected) => {
    expect(parseDuration(input)).toBe(expected);
  });
});

describe("formatDuration", () => {
  it.each([
    [0, ""],
    [0.75, "45 Min"],
    [2, "2 Std"],
    [1.5, "1 Std 30 Min"],
  ])("%d -> %s", (hours, expected) => {
    expect(formatDuration(hours)).toBe(expected);
  });
});
