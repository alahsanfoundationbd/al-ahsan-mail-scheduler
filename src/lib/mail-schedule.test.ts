import { describe, expect, it } from "vitest";
import { formatDhakaDateTime, parseDhakaDateTime, parseRecipients, toDhakaInputValue } from "./mail-schedule";

describe("Dhaka email scheduling", () => {
  it("converts the chosen Dhaka wall-clock time to UTC", () => {
    expect(parseDhakaDateTime("2026-12-12T10:30")).toBe("2026-12-12T04:30:00.000Z");
  });

  it("shows stored UTC schedules in Asia/Dhaka", () => {
    expect(formatDhakaDateTime("2026-12-12T04:30:00.000Z")).toContain("১০:৩০");
    expect(toDhakaInputValue("2026-12-12T04:30:00.000Z")).toBe("2026-12-12T10:30");
  });

  it("normalizes and deduplicates recipient addresses before planning", () => {
    expect(parseRecipients("ALICE@example.com, bob@example.com\nalice@example.com")).toEqual([
      "alice@example.com",
      "bob@example.com",
    ]);
  });
});