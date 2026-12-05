import { describe, it, expect } from "vitest";
import { db } from "@/lib/db";
import { toListingApiDto } from "@/modules/listings/service";
import { runJobsTick } from "@/jobs/runner";

describe("SRS §28 Listing DTO & Background Jobs Runner", () => {
  it("formats ZS-2026-000125 matching SRS §28 response structure", async () => {
    const listing = await db.listing.findUnique({
      where: { listingCode: "ZS-2026-000125" },
      include: { property: true, media: true, verifications: { where: { status: "APPROVED_BADGE" } } },
    });
    expect(listing).not.toBeNull();
    const dto = toListingApiDto(listing!);
    expect(dto.listingId).toBe("ZS-2026-000125");
    expect(dto.location.country).toBe("Pakistan");
    expect(dto.location.city).toBe("Sahiwal");
    expect(dto.price).toEqual({ amount: 25000000, currency: "PKR" });
    expect(dto.area).toEqual({
      value: 10,
      unit: "MARLA",
      squareFeet: 2250,
      squareFeetPerMarla: 225,
    });
    expect(dto.status).toBe("PUBLISHED");
  });

  it("executes runJobsTick() cleanly and records JobRun", async () => {
    const report = await runJobsTick();
    expect(report.durationMs).toBeGreaterThanOrEqual(0);
    const lastRun = await db.jobRun.findFirst({ orderBy: { ranAt: "desc" } });
    expect(lastRun?.status).toBe("SUCCESS");
  });
});
