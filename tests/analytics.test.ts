import { describe, expect, it } from "vitest";
import { bucketCounts, bucketStart, recentBuckets } from "@/lib/analytics/buckets";

describe("bucketing", () => {
  it("starts weeks on Monday", () => {
    expect(bucketStart("2026-12-02", "week")).toBe("2026-11-30");
    expect(bucketStart("2026-11-30", "week")).toBe("2026-11-30");
    expect(bucketStart("2026-12-06", "week")).toBe("2026-11-30");
  });
  it("starts months on the 1st", () => {
    expect(bucketStart("2026-12-31", "month")).toBe("2026-12-01");
  });
  it("lists recent buckets oldest first across a year boundary", () => {
    expect(recentBuckets("2026-02-10", "month", 3).map((x) => x.key)).toEqual(["2025-12-01", "2026-01-01", "2026-02-01"]);
    expect(recentBuckets("2026-12-02", "week", 2).map((x) => x.key)).toEqual(["2026-11-23", "2026-11-30"]);
  });
  it("zero-fills, sums and ignores out-of-window days", () => {
    const pts = bucketCounts(
      [{ day: "2026-12-01", count: 2 }, { day: "2026-12-02", count: 1 }, { day: "2026-11-24", count: 4 }, { day: "2020-01-01", count: 9 }],
      "2026-12-02", "week", 3,
    );
    expect(pts.map((p) => p.count)).toEqual([0, 4, 3]);
  });
});
