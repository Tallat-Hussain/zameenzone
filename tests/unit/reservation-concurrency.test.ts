import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/lib/db";
import { reserveUnitAtomic } from "@/modules/projects/service";

describe("Atomic unit reservation concurrency (TC-011, BR-017)", () => {
  let unitId = "";
  let userAId = "";
  let userBId = "";

  beforeAll(async () => {
    const users = await db.user.findMany({ take: 2 });
    userAId = users[0]!.id;
    userBId = users[1]!.id;

    const floor = await db.projectFloor.findFirst();
    const unit = await db.projectUnit.create({
      data: {
        floorId: floor!.id,
        unitCode: `CONC-${Date.now()}`,
        unitType: "APARTMENT",
        areaSqFt: 1200,
        pricePaisa: 1_500_000_000n,
        status: "AVAILABLE",
      },
    });
    unitId = unit.id;
  });

  it("allows at most one active exclusive reservation under concurrent requests", async () => {
    const results = await Promise.allSettled([
      reserveUnitAtomic(userAId, { unitId, holdMinutes: 30 }),
      reserveUnitAtomic(userBId, { unitId, holdMinutes: 30 }),
      reserveUnitAtomic(userAId, { unitId, holdMinutes: 30 }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(2);

    const activeCount = await db.unitReservation.count({
      where: { unitId, status: "ACTIVE" },
    });
    expect(activeCount).toBe(1);
  });
});
