import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/lib/db";
import { reserveUnitAtomic } from "@/modules/projects/service";
import { resetTestDatabase } from "../helpers/test-db";
import { createTestDeveloperProjectUnit, createTestOrganization, createTestUser } from "../helpers/factories";

describe("Atomic unit reservation concurrency (TC-011, BR-017)", () => {
  let unitId = "";
  let userAId = "";
  let userBId = "";

  beforeAll(async () => {
    await resetTestDatabase();
    const org = await createTestOrganization({ type: "DEVELOPER" });
    const userA = await createTestUser({ role: "CUSTOMER" });
    const userB = await createTestUser({ role: "CUSTOMER" });
    const { unit } = await createTestDeveloperProjectUnit({ organizationId: org.id });

    userAId = userA.user.id;
    userBId = userB.user.id;
    unitId = unit.id;
  });

  it("allows at most one active exclusive reservation under concurrent requests and enforces partial unique index", async () => {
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

    // Partial unique index must also reject a raw duplicate ACTIVE row
    await expect(
      db.unitReservation.create({
        data: {
          unitId,
          userId: userBId,
          status: "ACTIVE",
          expiresAt: new Date(Date.now() + 60_000),
        },
      }),
    ).rejects.toThrow();
  });
});
