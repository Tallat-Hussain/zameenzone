import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { GET as searchGet } from "@/app/api/v1/search/route";
import { parsePakistaniPriceInput } from "@/lib/money";
import { toSquareFeet } from "@/lib/units";
import { resetTestDatabase } from "../helpers/test-db";
import { createTestPropertyAndListing, createTestUser } from "../helpers/factories";

async function callSearchApi(params: Record<string, string>) {
  const qs = new URLSearchParams(params);
  const req = new NextRequest(`http://localhost:3000/api/v1/search?${qs.toString()}`);
  const res = await searchGet(req);
  expect(res.status).toBe(200);
  const json = (await res.json()) as {
    success: boolean;
    data: { items: Array<{ id: string; price: { amount: number }; property: { bedrooms: number; normalizedAreaSqFt: number } }>; total: number; page: number; pageSize: number };
  };
  expect(json.success).toBe(true);
  return json.data;
}

describe("Phase E: Complete Search & Filter Test Matrix against PostgreSQL", () => {
  let ids: Record<string, string> = {};
  let societyId = "";

  beforeAll(async () => {
    await resetTestDatabase();

    // Seed LocationNode hierarchy: Punjab -> Sahiwal District -> Sahiwal -> Farid Town
    const punjab = await db.locationNode.create({
      data: { name: "Punjab", slug: "punjab", level: "PROVINCE" },
    });
    const swlCity = await db.locationNode.create({
      data: { name: "Sahiwal", slug: "sahiwal", level: "CITY", parentId: punjab.id },
    });
    await db.locationNode.create({
      data: { name: "Farid Town", slug: "farid-town", level: "LOCALITY", parentId: swlCity.id },
    });

    const owner = await createTestUser({ role: "CUSTOMER" });
    const agent = await createTestUser({ role: "AGENT" });
    const societyRep = await createTestUser({ role: "SOCIETY_REP" });

    const soc = await db.society.create({
      data: {
        name: "Palm City Sahiwal",
        slug: "palm-city-sahiwal",
        city: "Sahiwal",
        province: "Punjab",
        nocStatus: "APPROVED",
        latitude: 30.675,
        longitude: 73.125,
      },
    });
    societyId = soc.id;

    // 1. Sahiwal Farid Town 10-Marla House (2.2 Crore, 4 bed, 4 bath, Furnished, Verified, Solar+Parking+Security)
    const l1 = await createTestPropertyAndListing({
      authorId: owner.user.id,
      purpose: "SALE",
      status: "PUBLISHED",
      category: "RESIDENTIAL",
      subType: "HOUSE",
      city: "Farid Town", // Deliberately stored in descendant city/locality to test LocationNode descendant resolution!
      locality: "Farid Town Block B",
      phaseName: "Phase 1",
      blockName: "Block B",
      societyId: soc.id,
      title: "Brand New 10 Marla House in Farid Town Sahiwal",
      description: "Corner family ghar with solar backup near Main Boulevard",
      priceRupees: 22_000_000,
      areaValue: 10,
      areaUnit: "MARLA", // 2250 sqFt
      normalizedAreaSqFt: toSquareFeet(10, "MARLA", 225),
      bedrooms: 4,
      bathrooms: 4,
      furnished: true,
      condition: "NEW",
      amenities: ["Parking", "Solar Panels", "Security"],
      relationshipToProp: "OWNER",
      latitude: 30.6682,
      longitude: 73.1114,
      publishedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
      verifiedBadge: true,
    });

    // 2. Lahore 5-Marla House (1.5 Crore, 3 bed, 3 bath, Unfurnished, Parking only, 12 days ago)
    const l2 = await createTestPropertyAndListing({
      authorId: agent.user.id,
      purpose: "SALE",
      status: "PUBLISHED",
      category: "RESIDENTIAL",
      subType: "HOUSE",
      city: "Lahore",
      locality: "DHA Phase 6",
      phaseName: "Phase 6",
      blockName: "Block K",
      title: "Modern 5 Marla House DHA Lahore",
      description: "Ghar in DHA Phase 6 with car porch",
      priceRupees: 15_000_000,
      areaValue: 5,
      areaUnit: "MARLA", // 1125 sqFt
      normalizedAreaSqFt: toSquareFeet(5, "MARLA", 225),
      bedrooms: 3,
      bathrooms: 3,
      furnished: false,
      condition: "GOOD",
      amenities: ["Parking"],
      relationshipToProp: "AUTHORIZED_AGENT",
      latitude: 31.4697,
      longitude: 74.4519,
      publishedAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000), // 12 days ago
    });

    // 3. Sahiwal 1-Kanal Plot (3.8 Crore, 0 bed, Corner+Security, 45 days ago)
    const l3 = await createTestPropertyAndListing({
      authorId: owner.user.id,
      purpose: "SALE",
      status: "PUBLISHED",
      category: "LAND",
      subType: "RESIDENTIAL_PLOT",
      city: "Sahiwal",
      locality: "Palm City",
      societyId: soc.id,
      title: "1 Kanal Residential Plot in Palm City Sahiwal",
      priceRupees: 38_000_000,
      areaValue: 1,
      areaUnit: "KANAL", // 4500 sqFt
      normalizedAreaSqFt: toSquareFeet(1, "KANAL", 225),
      bedrooms: 0,
      bathrooms: 0,
      furnished: false,
      condition: "NEW",
      amenities: ["Corner", "Security"],
      relationshipToProp: "OWNER",
      latitude: 30.675,
      longitude: 73.125,
      publishedAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
    });

    // 4. Lahore Flat for RENT (85,000 PKR, 2 bed, 2 bath, today)
    const l4 = await createTestPropertyAndListing({
      authorId: agent.user.id,
      purpose: "RENT",
      status: "PUBLISHED",
      category: "RESIDENTIAL",
      subType: "FLAT",
      city: "Lahore",
      locality: "Johar Town",
      title: "2 Bed Furnished Apartment for Rent",
      priceRupees: 85_000,
      areaValue: 1000,
      areaUnit: "SQFT",
      normalizedAreaSqFt: 1000,
      bedrooms: 2,
      bathrooms: 2,
      furnished: true,
      condition: "RENOVATED",
      amenities: ["Parking", "Gas"],
      relationshipToProp: "AUTHORIZED_AGENT",
      latitude: 31.469,
      longitude: 74.272,
      publishedAt: new Date(),
    });

    // 5. Excluded listings: SOLD, WITHDRAWN, query-time EXPIRED (status=PUBLISHED but past expiresAt), DRAFT
    const lSold = await createTestPropertyAndListing({
      authorId: owner.user.id,
      purpose: "SALE",
      status: "SOLD",
      city: "Sahiwal",
      title: "Sold Sahiwal House Should Not Appear",
      priceRupees: 10_000_000,
    });
    const lWithdrawn = await createTestPropertyAndListing({
      authorId: owner.user.id,
      purpose: "SALE",
      status: "WITHDRAWN",
      city: "Sahiwal",
      title: "Withdrawn Sahiwal House Should Not Appear",
      priceRupees: 10_000_000,
    });
    const lExpiredClock = await createTestPropertyAndListing({
      authorId: owner.user.id,
      purpose: "SALE",
      status: "PUBLISHED",
      city: "Sahiwal",
      title: "Expired Clock House Should Not Appear",
      priceRupees: 10_000_000,
      expiresAt: new Date(Date.now() - 60_000),
    });

    ids = {
      swlHouse: l1.listing.id,
      lhrHouse: l2.listing.id,
      swlPlot: l3.listing.id,
      lhrRentFlat: l4.listing.id,
      sold: lSold.listing.id,
      withdrawn: lWithdrawn.listing.id,
      expiredClock: lExpiredClock.listing.id,
    };
  });

  it("parses Pakistani lakh/crore/k price strings accurately", () => {
    expect(parsePakistaniPriceInput("2.5 Crore")).toBe(25_000_000);
    expect(parsePakistaniPriceInput("45 Lakh")).toBe(4_500_000);
    expect(parsePakistaniPriceInput("85k")).toBe(85_000);
    expect(parsePakistaniPriceInput("PKR 1,50,00,000")).toBe(15_000_000);
    expect(parsePakistaniPriceInput("not-a-price")).toBeUndefined();
  });

  it("never returns SOLD, WITHDRAWN, or query-time EXPIRED listings", async () => {
    const res = await callSearchApi({ purpose: "SALE", pageSize: "20" });
    const returnedIds = res.items.map((x) => x.id);
    expect(res.total).toBe(3);
    expect(returnedIds).toContain(ids.swlHouse);
    expect(returnedIds).toContain(ids.lhrHouse);
    expect(returnedIds).toContain(ids.swlPlot);
    expect(returnedIds).not.toContain(ids.sold);
    expect(returnedIds).not.toContain(ids.withdrawn);
    expect(returnedIds).not.toContain(ids.expiredClock);
  });

  it("supports city descendant resolution, phase/block, societyId, and Farid Town Sahiwal keyword query", async () => {
    // LocationNode descendant check: city=Sahiwal includes Farid Town
    const swlCityRes = await callSearchApi({ purpose: "SALE", city: "Sahiwal" });
    expect(swlCityRes.items.map((x) => x.id)).toEqual(expect.arrayContaining([ids.swlHouse, ids.swlPlot]));
    expect(swlCityRes.total).toBe(2);

    // Phase & block
    const phaseBlockRes = await callSearchApi({ purpose: "SALE", phase: "Phase 1", block: "Block B" });
    expect(phaseBlockRes.items.map((x) => x.id)).toEqual([ids.swlHouse]);

    // Society filter
    const socRes = await callSearchApi({ purpose: "SALE", societyId });
    expect(socRes.total).toBe(2);

    // Natural query "Farid Town Sahiwal"
    const ftRes = await callSearchApi({ purpose: "SALE", q: "Farid Town Sahiwal" });
    expect(ftRes.items.map((x) => x.id)).toEqual([ids.swlHouse]);
  });

  it("supports lakh/crore price filters and Marla/Kanal area conversions at exact boundaries", async () => {
    const priceRes = await callSearchApi({
      purpose: "SALE",
      minPrice: "1.4 Crore",
      maxPrice: "2.3 Crore",
    });
    expect(priceRes.items.map((x) => x.id)).toEqual(expect.arrayContaining([ids.lhrHouse, ids.swlHouse]));
    expect(priceRes.total).toBe(2);

    // 5 Marla boundary (1125 sqFt) to 10 Marla boundary (2250 sqFt)
    const marlaRes = await callSearchApi({
      purpose: "SALE",
      minArea: "5",
      maxArea: "10",
      areaUnit: "MARLA",
    });
    expect(marlaRes.items.map((x) => x.id)).toEqual(expect.arrayContaining([ids.lhrHouse, ids.swlHouse]));
    expect(marlaRes.total).toBe(2);

    // 1 Kanal exact minimum
    const kanalRes = await callSearchApi({
      purpose: "SALE",
      minArea: "1",
      areaUnit: "KANAL",
    });
    expect(kanalRes.items.map((x) => x.id)).toEqual([ids.swlPlot]);
  });

  it("supports bedrooms/bathrooms N+, furnished, amenities AND vs OR, verifiedOnly, postedWithinDays, and sellerType", async () => {
    const bedsRes = await callSearchApi({ purpose: "SALE", bedrooms: "4", bathrooms: "4" });
    expect(bedsRes.items.map((x) => x.id)).toEqual([ids.swlHouse]);

    const unfurnishedRes = await callSearchApi({ purpose: "SALE", furnished: "false" });
    expect(unfurnishedRes.items.map((x) => x.id)).toEqual(expect.arrayContaining([ids.lhrHouse, ids.swlPlot]));

    const verifiedRes = await callSearchApi({ purpose: "SALE", verifiedOnly: "true" });
    expect(verifiedRes.items.map((x) => x.id)).toEqual([ids.swlHouse]);

    const posted7d = await callSearchApi({ purpose: "SALE", postedWithinDays: "7" });
    expect(posted7d.items.map((x) => x.id)).toEqual([ids.swlHouse]);

    const agentRes = await callSearchApi({ purpose: "SALE", sellerType: "AGENT" });
    expect(agentRes.items.map((x) => x.id)).toEqual([ids.lhrHouse]);

    // Amenities AND vs OR
    const andRes = await callSearchApi({
      purpose: "SALE",
      amenities: "Parking,Solar Panels",
      amenitiesMode: "AND",
    });
    expect(andRes.items.map((x) => x.id)).toEqual([ids.swlHouse]);

    const orRes = await callSearchApi({
      purpose: "SALE",
      amenities: "Solar Panels,Corner",
      amenitiesMode: "OR",
    });
    expect(orRes.items.map((x) => x.id)).toEqual(expect.arrayContaining([ids.swlHouse, ids.swlPlot]));
    expect(orRes.total).toBe(2);
  });

  it("supports Urdu, Roman Urdu, fuzzy city typos, geo bounds/radius, sorting, and defensive edge cases", async () => {
    // Urdu ghar + Roman Urdu typo Lahor
    const urduGhar = await callSearchApi({ purpose: "SALE", q: "گھر" });
    expect(urduGhar.items.map((x) => x.id)).toEqual(expect.arrayContaining([ids.swlHouse, ids.lhrHouse]));

    const typoLahor = await callSearchApi({ purpose: "SALE", q: "Lahor" });
    expect(typoLahor.items.map((x) => x.id)).toEqual([ids.lhrHouse]);

    const rentKiraya = await callSearchApi({ q: "kiraya Lahore" });
    expect(rentKiraya.items.map((x) => x.id)).toEqual([ids.lhrRentFlat]);

    // Geo radius around Sahiwal center (within 5km)
    const geoRes = await callSearchApi({
      purpose: "SALE",
      lat: "30.670",
      lng: "73.115",
      radiusKm: "5",
    });
    expect(geoRes.items.map((x) => x.id)).toEqual(expect.arrayContaining([ids.swlHouse, ids.swlPlot]));
    expect(geoRes.total).toBe(2);

    // Map bounding box around Lahore DHA
    const boundsRes = await callSearchApi({
      purpose: "SALE",
      minLat: "31.4",
      maxLat: "31.5",
      minLng: "74.4",
      maxLng: "74.5",
    });
    expect(boundsRes.items.map((x) => x.id)).toEqual([ids.lhrHouse]);

    // Sort orders
    const priceAsc = await callSearchApi({ purpose: "SALE", sort: "price_asc" });
    expect(priceAsc.items.map((x) => x.id)).toEqual([ids.lhrHouse, ids.swlHouse, ids.swlPlot]);

    const areaDesc = await callSearchApi({ purpose: "SALE", sort: "area_desc" });
    expect(areaDesc.items.map((x) => x.id)).toEqual([ids.swlPlot, ids.swlHouse, ids.lhrHouse]);

    // Pagination + total count consistency
    const page1 = await callSearchApi({ purpose: "SALE", sort: "price_asc", page: "1", pageSize: "2" });
    const page2 = await callSearchApi({ purpose: "SALE", sort: "price_asc", page: "2", pageSize: "2" });
    expect(page1.total).toBe(3);
    expect(page2.total).toBe(3);
    expect(page1.items.length).toBe(2);
    expect(page2.items.length).toBe(1);

    // Contradictory range & tsquery punctuation edge cases never crash
    const emptyRange = await callSearchApi({ purpose: "SALE", minPrice: "5 Crore", maxPrice: "1 Crore" });
    expect(emptyRange.total).toBe(0);
    const weirdChars = await callSearchApi({ purpose: "SALE", q: "()|!& %% ___ $$$" });
    expect(weirdChars.total).toBe(0);
  });
});
