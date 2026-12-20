import { describe, expect, it } from "vitest";
import { describeSchedule, nextRun, schedulePreview, validateCron } from "@/lib/schedule";

describe("schedule", () => {
  it("describes Mon/Wed/Fri 09:00 in Ho Chi Minh time", () => {
    expect(describeSchedule("0 9 * * 1,3,5", "Asia/Ho_Chi_Minh")).toBe(
      "Every Mon/Wed/Fri at 09:00 Asia/Ho_Chi_Minh"
    );
  });

  it("calculates the next run in the project timezone", () => {
    const next = nextRun("0 0 1 * *", "Asia/Ho_Chi_Minh", new Date("2026-01-15T00:00:00Z"));
    expect(next.toISOString()).toBe("2026-01-31T17:00:00.000Z");
  });

  it("includes a human preview and next run", () => {
    const preview = schedulePreview(
      "0 9 * * 1,3,5",
      "Asia/Ho_Chi_Minh",
      new Date("2026-12-20T00:00:00Z")
    );
    expect(preview).toContain("Every Mon/Wed/Fri at 09:00 Asia/Ho_Chi_Minh");
    expect(preview).toContain("Lần chạy tiếp theo:");
  });

  it("validates cron and timezone", () => {
    expect(validateCron("0 9 * * 1,3,5", "Asia/Ho_Chi_Minh")).toBe(true);
    expect(validateCron("not a cron", "Asia/Ho_Chi_Minh")).toBe(false);
  });
});
