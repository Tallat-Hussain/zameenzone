import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/lib/db";
import { resetTestDatabase } from "../helpers/test-db";
import { createTestOrganization, createTestPropertyAndListing, createTestUser } from "../helpers/factories";
import { createListingDraft, moderateListing, updateListingDetails } from "@/modules/listings/service";
import { createTenancy, createMaintenanceRequest, markRentSchedulePaid, settleSecurityDeposit } from "@/modules/tenancy/service";
import { createSociety, importSocietyGisLayer } from "@/modules/gis/service";
import { addProjectUnit, createDeveloperProject, releaseUnitReservation, reserveUnitAtomic } from "@/modules/projects/service";
import { initiateCheckout } from "@/modules/billing/service";
import { appealVerificationCase, decideVerificationCase, submitVerificationCase } from "@/modules/verification/service";
import { createCrmLead, getOrgCrmDashboard, transitionCrmLead } from "@/modules/crm/service";

describe("Phase E: Core Modules Logic, Concurrency, IDOR Isolation & Workflows", () => {
  beforeAll(async () => {
    await resetTestDatabase();
  });

  it("generates collision-free listingCodes concurrently, blocks self-moderation, and routes material edits back to SUBMITTED", async () => {
    const seller = await createTestUser({ role: "CUSTOMER" });
    const admin = await createTestUser({ role: "ADMIN", mfaEnabled: true });
    const buyer = await createTestUser({ role: "CUSTOMER" });

    const draftInput = (idx: number) => ({
      category: "RESIDENTIAL" as const,
      subType: "HOUSE" as const,
      purpose: "SALE" as const,
      title: `Concurrent Test House ${idx} Sahiwal`,
      description: "Solid masonry house with complete utilities and proper registry.",
      priceRupees: 18_000_000,
      negotiable: true,
      areaValue: 7,
      areaUnit: "MARLA" as const,
      marlaStandardSqFt: 225 as const,
      province: "Punjab",
      district: "Sahiwal",
      city: "Sahiwal",
      locality: "Farid Town",
      bedrooms: 3,
      bathrooms: 3,
      furnished: true,
      kitchens: 1,
      floors: 2,
      condition: "BRAND_NEW" as const,
      ownershipType: "FREEHOLD" as const,
      possessionStatus: "READY" as const,
      amenities: ["Parking"],
      utilities: ["Electricity", "Water"],
      relationshipToProp: "OWNER" as const,
      authorityDeclared: true,
      submitImmediately: true,
    });

    const [d1, d2, d3] = await Promise.all([
      createListingDraft(seller.authUser, draftInput(1)),
      createListingDraft(seller.authUser, draftInput(2)),
      createListingDraft(seller.authUser, draftInput(3)),
    ]);

    const codes = new Set([d1.listingId, d2.listingId, d3.listingId]);
    expect(codes.size).toBe(3);

    // Self-moderation forbidden
    await expect(
      moderateListing(seller.authUser, d1.id, { decision: "APPROVE" }),
    ).rejects.toMatchObject({ status: 403 });

    // Independent moderator approves
    const pub = await moderateListing(admin.authUser, d1.id, { decision: "APPROVE" });
    expect(pub.status).toBe("PUBLISHED");

    // Buyer favorites listing -> price drop notifies buyer & triggers re-review (BR-024)
    await db.favorite.create({ data: { userId: buyer.user.id, listingId: d1.id } });
    const edited = await updateListingDetails(seller.authUser, d1.id, { priceRupees: 16_500_000 });
    expect(edited.status).toBe("SUBMITTED");

    const priceDropNotif = await db.notification.findFirst({
      where: { userId: buyer.user.id, type: "PRICE_DROP" },
    });
    expect(priceDropNotif).not.toBeNull();
  });

  it("prevents IDOR across tenancies and enforces CRM organization isolation", async () => {
    const landlord = await createTestUser({ role: "CUSTOMER" });
    const intruder = await createTestUser({ role: "CUSTOMER" });

    const { property } = await createTestPropertyAndListing({ authorId: landlord.user.id });
    const start = new Date();
    const end = new Date(start.getTime() + 365 * 24 * 3600 * 1000);

    const tenancy = await createTenancy(landlord.user.id, {
      propertyId: property.id,
      tenantName: "Ali Khan",
      tenantPhone: "+923001112233",
      monthlyRentRupees: 55_000,
      depositRupees: 110_000,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
    });

    const sched = await db.rentSchedule.findFirstOrThrow({ where: { tenancyId: tenancy.id } });
    const dep = await db.securityDeposit.findFirstOrThrow({ where: { tenancyId: tenancy.id } });

    // Intruder cannot mutate landlord's tenancy, rent schedule, or deposit
    await expect(
      createMaintenanceRequest(intruder.user.id, { tenancyId: tenancy.id, title: "Plumbing" }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(markRentSchedulePaid(intruder.user.id, sched.id)).rejects.toMatchObject({ status: 403 });
    await expect(settleSecurityDeposit(intruder.user.id, dep.id, 0)).rejects.toMatchObject({ status: 403 });

    // Landlord succeeds
    await createMaintenanceRequest(landlord.user.id, { tenancyId: tenancy.id, title: "Paint repair", costRupees: 5000 });
    const paid = await markRentSchedulePaid(landlord.user.id, sched.id);
    expect(paid.status).toBe("PAID");
    const refunded = await settleSecurityDeposit(landlord.user.id, dep.id, 5000);
    expect(refunded.status).toBe("DEDUCTED");

    // Organization isolation in CRM
    const orgA = await createTestOrganization({ type: "AGENCY", name: "Alpha Realty" });
    const orgB = await createTestOrganization({ type: "AGENCY", name: "Beta Estates" });
    const agentA = await createTestUser({ role: "AGENT", organizationId: orgA.id });
    const agentB = await createTestUser({ role: "AGENT", organizationId: orgB.id });

    const lead = await createCrmLead(agentA.authUser, {
      organizationId: orgA.id,
      customerName: "Sana",
      title: "10 Marla Sahiwal",
      source: "DIRECT",
      budgetRupees: 20_000_000,
    });

    await expect(getOrgCrmDashboard(agentB.authUser, orgA.id)).rejects.toMatchObject({ status: 403 });
    await expect(
      transitionCrmLead(agentB.authUser, lead.id, { stage: "CONTACTED" }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("supports society creation + GeoJSON overlap check, developer unit add + reservation release, coupon bounds, and verification appeal", async () => {
    const rep = await createTestUser({ role: "SOCIETY_REP" });
    const devOrg = await createTestOrganization({ type: "DEVELOPER", name: "Crescent Dev" });
    const dev = await createTestUser({ role: "DEVELOPER", organizationId: devOrg.id });
    const buyer = await createTestUser({ role: "CUSTOMER" });
    const verifier = await createTestUser({ role: "VERIFIER", mfaEnabled: true });

    // Society + overlapping GIS plot import
    const soc = await createSociety(rep.authUser, {
      name: "Green Valley Sahiwal",
      city: "Sahiwal",
      province: "Punjab",
      nocStatus: "APPROVED",
      latitude: 30.67,
      longitude: 73.12,
    });
    expect(soc.phases.length).toBeGreaterThan(0);

    const geoPayload = JSON.stringify({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { plotNumber: "P-10", areaSqFt: 2250 },
          geometry: {
            type: "Polygon",
            coordinates: [[[73.12, 30.67], [73.121, 30.67], [73.121, 30.671], [73.12, 30.671], [73.12, 30.67]]],
          },
        },
      ],
    });
    const imp1 = await importSocietyGisLayer(rep.authUser, {
      societyId: soc.id,
      format: "GEOJSON",
      source: "Survey",
      version: "1.0",
      layoutStatus: "APPROVED",
      rawData: geoPayload,
    });
    expect(imp1.importedCount).toBe(1);
    const imp2 = await importSocietyGisLayer(rep.authUser, {
      societyId: soc.id,
      format: "GEOJSON",
      source: "Survey",
      version: "1.1",
      layoutStatus: "APPROVED",
      rawData: geoPayload,
    });
    expect(imp2.overlapCount).toBe(1);

    // Developer project + add unit + reserve + release
    const proj = await createDeveloperProject(dev.authUser, {
      organizationId: devOrg.id,
      name: "Sahiwal Business Arcade",
      city: "Sahiwal",
      locality: "GT Road",
      description: "Commercial and apartment complex",
      minPriceRupees: 8_000_000,
      maxPriceRupees: 25_000_000,
      latitude: 30.67,
      longitude: 73.11,
    });
    const addedUnit = await addProjectUnit(dev.authUser, {
      projectId: proj.id,
      unitCode: "B-205",
      unitType: "SHOP",
      areaSqFt: 450,
      priceRupees: 12_000_000,
    });
    expect(addedUnit.unitCode).toBe("B-205");

    await reserveUnitAtomic(buyer.user.id, { unitId: addedUnit.id, holdMinutes: 60 });
    const released = await releaseUnitReservation(buyer.authUser, addedUnit.id);
    expect(released.status).toBe("AVAILABLE");

    // Coupon expiry check
    const plan = await db.packagePlan.create({
      data: {
        code: `PRO_${Date.now()}`,
        name: "Pro Plan",
        monthlyPaisa: 500_000n,
        listingQuota: 20,
        promoCredits: 5,
      },
    });
    await db.coupon.create({
      data: {
        code: "EXPIRED99",
        discountPct: 50,
        maxUses: 10,
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    const checkout = await initiateCheckout(buyer.authUser, {
      purpose: "SUBSCRIPTION",
      referenceId: plan.id,
      gateway: "SANDBOX_CARD",
      couponCode: "EXPIRED99",
    });
    expect(checkout.feeBreakdown.discountRupees).toBe(0);

    // Verification submit + reject + appeal
    const vr = await submitVerificationCase(buyer.authUser, {
      targetLevel: "IDENTITY_VERIFIED",
      docType: "CNIC",
      storageKey: "private/cnic-test.pdf",
      mimeType: "application/pdf",
      notes: "36502-XXXXXXX-1",
    });
    await decideVerificationCase(verifier.authUser, vr.id, {
      decision: "REJECT",
      notes: "Blurry document",
    });
    const appealed = await appealVerificationCase(buyer.user.id, vr.id, "Re-uploaded crisp scan");
    expect(appealed.status).toBe("APPEALED");
  });
});
