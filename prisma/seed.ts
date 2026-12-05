import "dotenv/config";
import argon2 from "argon2";
import { db } from "../src/lib/db";
import { encryptSensitive, maskCnic } from "../src/lib/crypto";
import { Money } from "../src/lib/money";
import { toSquareFeet } from "../src/lib/units";
import { generatePropertySvgDataUri } from "../src/lib/synthetic-assets";
import { writeAuditLog } from "../src/lib/audit";

const DEMO_TOTP_SECRET = "JBSWY3DPEHPK3PXP";

function makeRectPolygon(lng: number, lat: number, dLng = 0.00035, dLat = 0.00025): string {
  const coords = [
    [lng, lat],
    [lng + dLng, lat],
    [lng + dLng, lat + dLat],
    [lng, lat + dLat],
    [lng, lat],
  ];
  return JSON.stringify({ type: "Polygon", coordinates: [coords] });
}

async function main() {
  const existingUsers = await db.user.count();
  if (existingUsers > 0) {
    console.log("Database already seeded. Run `npm run reset` first to re-seed cleanly.");
    return;
  }

  console.log("Seeding ZAMEENZONE demo marketplace...");
  const pwHash = await argon2.hash("Zameen@2026!", { type: argon2.argon2id });
  const encryptedTotp = encryptSensitive(DEMO_TOTP_SECRET);

  // 1. Locations (All Pakistan provinces/territories + major districts/cities)
  const pk = await db.locationNode.create({
    data: { level: "COUNTRY", name: "Pakistan", nameUr: "پاکستان", slug: "pakistan", latitude: 30.3753, longitude: 69.3451 },
  });

  const provinces = [
    {
      name: "Punjab",
      nameUr: "پنجاب",
      slug: "punjab",
      cities: [
        { name: "Sahiwal", nameUr: "ساہیوال", slug: "sahiwal", lat: 30.6682, lng: 73.1114 },
        { name: "Lahore", nameUr: "لاہور", slug: "lahore", lat: 31.5204, lng: 74.3587 },
        { name: "Rawalpindi", nameUr: "راولپنڈی", slug: "rawalpindi", lat: 33.5651, lng: 73.0169 },
        { name: "Multan", nameUr: "ملتان", slug: "multan", lat: 30.1575, lng: 71.5249 },
        { name: "Faisalabad", nameUr: "فیصل آباد", slug: "faisalabad", lat: 31.4504, lng: 73.135 },
      ],
    },
    {
      name: "Islamabad Capital Territory",
      nameUr: "اسلام آباد",
      slug: "ict",
      cities: [{ name: "Islamabad", nameUr: "اسلام آباد", slug: "islamabad", lat: 33.6844, lng: 73.0479 }],
    },
    {
      name: "Sindh",
      nameUr: "سندھ",
      slug: "sindh",
      cities: [
        { name: "Karachi", nameUr: "کراچی", slug: "karachi", lat: 24.8607, lng: 67.0011 },
        { name: "Hyderabad", nameUr: "حیدرآباد", slug: "hyderabad", lat: 25.396, lng: 68.3578 },
      ],
    },
    {
      name: "Khyber Pakhtunkhwa",
      nameUr: "خیبر پختونخوا",
      slug: "kpk",
      cities: [
        { name: "Peshawar", nameUr: "پشاور", slug: "peshawar", lat: 34.0151, lng: 71.5249 },
        { name: "Abbottabad", nameUr: "ایبٹ آباد", slug: "abbottabad", lat: 34.1688, lng: 73.2215 },
      ],
    },
    {
      name: "Balochistan",
      nameUr: "بلوچستان",
      slug: "balochistan",
      cities: [{ name: "Quetta", nameUr: "کوئٹہ", slug: "quetta", lat: 30.1798, lng: 66.975 }],
    },
    {
      name: "Gilgit-Baltistan",
      nameUr: "گلگت بلتستان",
      slug: "gilgit-baltistan",
      cities: [{ name: "Gilgit", nameUr: "گلگت", slug: "gilgit", lat: 35.9208, lng: 74.308 }],
    },
    {
      name: "Azad Jammu & Kashmir",
      nameUr: "آزاد جموں و کشمیر",
      slug: "ajk",
      cities: [{ name: "Muzaffarabad", nameUr: "مظفرآباد", slug: "muzaffarabad", lat: 34.3551, lng: 73.4769 }],
    },
  ];

  for (const prov of provinces) {
    const pNode = await db.locationNode.create({
      data: { parentId: pk.id, level: "PROVINCE", name: prov.name, nameUr: prov.nameUr, slug: prov.slug },
    });
    for (const c of prov.cities) {
      const dNode = await db.locationNode.create({
        data: { parentId: pNode.id, level: "DISTRICT", name: `${c.name} District`, slug: `${c.slug}-district` },
      });
      await db.locationNode.create({
        data: {
          parentId: dNode.id,
          level: "CITY",
          name: c.name,
          nameUr: c.nameUr,
          slug: c.slug,
          latitude: c.lat,
          longitude: c.lng,
        },
      });
    }
  }

  // 2. Organizations (20 agencies + 5 developers + 1 society rep org)
  const agencies = [];
  const agencySpecs = [
    { name: "Sahiwal Crescent Estates", city: "Sahiwal", verified: "VERIFIED", rating: 4.8 },
    { name: "Lahore Meridian Realtors", city: "Lahore", verified: "VERIFIED", rating: 4.7 },
    { name: "Margalla Foothills Realty", city: "Islamabad", verified: "VERIFIED", rating: 4.9 },
    { name: "Potohar Heritage Associates", city: "Rawalpindi", verified: "VERIFIED", rating: 4.5 },
    { name: "Chenab Urban Brokers", city: "Multan", verified: "PENDING", rating: 4.4 },
    { name: "Lyallpur Prime Properties", city: "Faisalabad", verified: "VERIFIED", rating: 4.6 },
    { name: "Arabian Sea Estates", city: "Karachi", verified: "VERIFIED", rating: 4.7 },
    { name: "Ganjibar Land Consultants", city: "Sahiwal", verified: "VERIFIED", rating: 4.6 },
    { name: "Farid Town Realty Hub", city: "Sahiwal", verified: "VERIFIED", rating: 4.5 },
    { name: "Ravi Canal Associates", city: "Lahore", verified: "UNVERIFIED", rating: 4.1 },
    { name: "Capital Crest Advisors", city: "Islamabad", verified: "VERIFIED", rating: 4.8 },
    { name: "Clifton Horizon Realtors", city: "Karachi", verified: "VERIFIED", rating: 4.6 },
    { name: "Nishtar Square Estates", city: "Multan", verified: "UNVERIFIED", rating: 4.2 },
    { name: "Kohinoor City Brokers", city: "Faisalabad", verified: "VERIFIED", rating: 4.4 },
    { name: "Chakrala Property Solutions", city: "Rawalpindi", verified: "PENDING", rating: 4.3 },
    { name: "Harappa Heritage Estates", city: "Sahiwal", verified: "VERIFIED", rating: 4.7 },
    { name: "High Street Realtors", city: "Sahiwal", verified: "VERIFIED", rating: 4.5 },
    { name: "Gulberg Civic Realty", city: "Lahore", verified: "VERIFIED", rating: 4.8 },
    { name: "Khyber Gateway Estates", city: "Peshawar", verified: "VERIFIED", rating: 4.5 },
    { name: "Indus Delta Properties", city: "Karachi", verified: "PENDING", rating: 4.3 },
  ];

  for (let i = 0; i < agencySpecs.length; i++) {
    const spec = agencySpecs[i]!;
    const org = await db.organization.create({
      data: {
        type: "AGENCY",
        name: spec.name,
        slug: spec.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        tagline: `Trusted real estate advisory in ${spec.city}`,
        city: spec.city,
        address: `Plot ${12 + i}, Main Boulevard, ${spec.city}`,
        phone: `+92300900${String(100 + i)}`,
        email: `contact@${spec.name.toLowerCase().replace(/[^a-z0-9]/g, "")}.pk`,
        fbrNtn: `NTN-4100${100 + i}`,
        dnfbpRegistered: spec.verified === "VERIFIED",
        verificationStatus: spec.verified,
        ratingAvg: spec.rating,
        reviewCount: 4 + (i % 7),
        branches: {
          create: {
            name: `${spec.city} Head Office`,
            city: spec.city,
            address: `Office ${i + 1}, Commercial Zone, ${spec.city}`,
            isHeadOffice: true,
          },
        },
      },
    });
    agencies.push(org);
  }

  const devSpecs = [
    { name: "Indus Skyline Developers", city: "Sahiwal" },
    { name: "Ganjibar Builders & Estates", city: "Lahore" },
    { name: "Margalla Summit Developments", city: "Islamabad" },
    { name: "Crescent Bay Construction", city: "Karachi" },
    { name: "Chenab Heights Group", city: "Multan" },
  ];
  const devOrgs = [];
  for (const d of devSpecs) {
    const org = await db.organization.create({
      data: {
        type: "DEVELOPER",
        name: d.name,
        slug: d.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        city: d.city,
        verificationStatus: "VERIFIED",
        secpNumber: `SECP-${Math.floor(10000 + Math.random() * 80000)}`,
        ratingAvg: 4.7,
        reviewCount: 8,
      },
    });
    devOrgs.push(org);
  }

  const societyOrg = await db.organization.create({
    data: {
      type: "SOCIETY",
      name: "Sahiwal Green Enclave Management",
      slug: "sahiwal-green-enclave-mgmt",
      city: "Sahiwal",
      verificationStatus: "VERIFIED",
    },
  });

  // 3. Seeded Users (1 per role + extra agents)
  async function makeUser(params: {
    email: string;
    phone: string;
    fullName: string;
    role: string;
    orgId?: string;
    staffMfa?: boolean;
    level?: number;
    cnic?: string;
  }) {
    return db.user.create({
      data: {
        email: params.email,
        phone: params.phone,
        passwordHash: pwHash,
        fullName: params.fullName,
        emailVerified: true,
        phoneVerified: true,
        mfaEnabled: Boolean(params.staffMfa),
        mfaSecretEncrypted: params.staffMfa ? encryptedTotp : null,
        verificationLevel: params.level ?? (params.staffMfa ? 5 : 2),
        cnicEncrypted: params.cnic ? encryptSensitive(params.cnic) : null,
        cnicMasked: params.cnic ? maskCnic(params.cnic) : null,
        profile: { create: { city: "Sahiwal", bio: `${params.fullName} — Demo seeded account` } },
        preferences: { create: { locale: "en", marlaSqFt: 225, areaUnit: "MARLA" } },
        roles: { create: { role: params.role, organizationId: params.orgId ?? null } },
        ...(params.orgId
          ? { orgMemberships: { create: { organizationId: params.orgId, roleInOrg: "OWNER" } } }
          : {}),
      },
    });
  }

  const customer = await makeUser({
    email: "customer@zameenzone.pk",
    phone: "+923001110001",
    fullName: "Bilal Ahmed (Customer)",
    role: "CUSTOMER",
    cnic: "3650212345671",
  });
  const seller = await makeUser({
    email: "seller@zameenzone.pk",
    phone: "+923001110002",
    fullName: "Tariq Mahmood (Owner)",
    role: "CUSTOMER",
    level: 3,
    cnic: "3650298765433",
  });
  const agent1 = await makeUser({
    email: "agent1@zameenzone.pk",
    phone: "+923001110003",
    fullName: "Usman Raza (Sahiwal Crescent)",
    role: "AGENCY_OWNER",
    orgId: agencies[0]!.id,
    level: 4,
  });
  // Also grant AGENT role to agent1
  await db.userRole.create({
    data: { userId: agent1.id, role: "AGENT", organizationId: agencies[0]!.id },
  });

  const agent2 = await makeUser({
    email: "agent2@zameenzone.pk",
    phone: "+923001110004",
    fullName: "Sanaullah Khan (Lahore Meridian)",
    role: "AGENT",
    orgId: agencies[1]!.id,
    level: 4,
  });
  await makeUser({
    email: "developer@zameenzone.pk",
    phone: "+923001110005",
    fullName: "Kamran Siddiqui (Developer)",
    role: "DEVELOPER",
    orgId: devOrgs[0]!.id,
    level: 4,
  });
  await makeUser({
    email: "society@zameenzone.pk",
    phone: "+923001110006",
    fullName: "Hafiz Imran (Society Rep)",
    role: "SOCIETY_REP",
    orgId: societyOrg.id,
    level: 4,
  });
  const verifier = await makeUser({
    email: "verifier@zameenzone.pk",
    phone: "+923001110007",
    fullName: "Ayesha Malik (Verifier)",
    role: "VERIFIER",
    staffMfa: true,
  });
  const finance = await makeUser({
    email: "finance@zameenzone.pk",
    phone: "+923001110008",
    fullName: "Farhan Qureshi (Finance)",
    role: "FINANCE",
    staffMfa: true,
  });
  const finance2 = await makeUser({
    email: "finance2@zameenzone.pk",
    phone: "+923001110014",
    fullName: "Nadia Javed (Finance Approver)",
    role: "FINANCE",
    staffMfa: true,
  });
  const supportUser = await makeUser({
    email: "support@zameenzone.pk",
    phone: "+923001110009",
    fullName: "Zainab Tariq (Support)",
    role: "SUPPORT",
    staffMfa: true,
  });
  const cmsEditor = await makeUser({
    email: "cms@zameenzone.pk",
    phone: "+923001110010",
    fullName: "Hamza Sheikh (CMS Editor)",
    role: "CMS_EDITOR",
    staffMfa: true,
  });
  await makeUser({
    email: "compliance@zameenzone.pk",
    phone: "+923001110011",
    fullName: "Dr. Sadia Noor (Compliance)",
    role: "COMPLIANCE",
    staffMfa: true,
  });
  await makeUser({
    email: "auditor@zameenzone.pk",
    phone: "+923001110012",
    fullName: "Rizwan Butt (Auditor)",
    role: "AUDITOR",
    staffMfa: true,
  });
  const admin = await makeUser({
    email: "admin@zameenzone.pk",
    phone: "+923001110013",
    fullName: "Admin ZAMEENZONE",
    role: "ADMIN",
    staffMfa: true,
  });

  // 4. 6 Fictional Housing Societies with GeoJSON phases, blocks, and plots
  const societySeeds = [
    {
      name: "Sahiwal Green Enclave (Fictional Demo)",
      nameUr: "ساہیوال گرین انکلیو (ڈیمو)",
      city: "Sahiwal",
      province: "Punjab",
      lat: 30.674,
      lng: 73.128,
      nocStatus: "APPROVED",
      authority: "Sahiwal Development Authority (Demo)",
      devPct: 82,
      orgId: societyOrg.id,
    },
    {
      name: "Chenab Model City (Fictional Demo)",
      nameUr: "چناب ماڈل سٹی (ڈیمو)",
      city: "Sahiwal",
      province: "Punjab",
      lat: 30.652,
      lng: 73.089,
      nocStatus: "APPROVED",
      authority: "TMA Sahiwal (Demo)",
      devPct: 68,
    },
    {
      name: "Ravi Palm Residencia (Fictional Demo)",
      nameUr: "راوی پام ریزیڈنشیا (ڈیمو)",
      city: "Lahore",
      province: "Punjab",
      lat: 31.462,
      lng: 74.291,
      nocStatus: "APPROVED",
      authority: "LDA (Demo)",
      devPct: 90,
    },
    {
      name: "Margalla Heights Valley (Fictional Demo)",
      nameUr: "مارگلہ ہائٹس ویلی (ڈیمو)",
      city: "Islamabad",
      province: "Islamabad Capital Territory",
      lat: 33.661,
      lng: 73.012,
      nocStatus: "UNDER_PROCESS",
      authority: "CDA (Demo)",
      devPct: 45,
    },
    {
      name: "Indus Creek Town (Fictional Demo)",
      nameUr: "انڈس کریک ٹاؤن (ڈیمو)",
      city: "Karachi",
      province: "Sindh",
      lat: 24.892,
      lng: 67.071,
      nocStatus: "APPROVED",
      authority: "SBCA (Demo)",
      devPct: 75,
    },
    {
      name: "Lyallpur Crown Villas (Fictional Demo)",
      nameUr: "لائل پور کراؤن ولاز (ڈیمو)",
      city: "Faisalabad",
      province: "Punjab",
      lat: 31.425,
      lng: 73.095,
      nocStatus: "PROPOSED",
      authority: "FDA (Demo)",
      devPct: 25,
    },
  ];

  const seededSocieties = [];
  const seededPlots = [];

  for (const s of societySeeds) {
    const society = await db.society.create({
      data: {
        organizationId: s.orgId ?? null,
        name: s.name,
        nameUr: s.nameUr,
        slug: s.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        city: s.city,
        province: s.province,
        authorityName: s.authority,
        nocStatus: s.nocStatus,
        nocReference: `NOC-DEMO-${Math.floor(1000 + Math.random() * 9000)}`,
        description: `Fictional demonstration master-planned housing society in ${s.city} for GIS Plot Finder and verification testing.`,
        transferProcedure: "Submit allotment letter, biometric transfer form, and society clearance challan at Society Transfer Desk.",
        chargesInfo: "Transfer fee PKR 25,000 (illustrative); annual maintenance PKR 2,500/month.",
        possessionInfo: s.devPct > 70 ? "Possession available in Phase 1 Blocks A & B" : "Possession expected next year",
        developmentPct: s.devPct,
        amenitiesJson: JSON.stringify(["Underground Electricity", "Grand Mosque", "Central Park", "24/7 Gated Security", "School Site"]),
        noticesJson: JSON.stringify(["Demo Masterplan v1.0 published — maps do not certify legal title."]),
        latitude: s.lat,
        longitude: s.lng,
        geometryJson: makeRectPolygon(s.lng - 0.004, s.lat - 0.004, 0.008, 0.008),
      },
    });
    seededSocieties.push(society);

    const phase1 = await db.societyPhase.create({
      data: {
        societyId: society.id,
        name: "Phase 1",
        slug: "phase-1",
        layoutStatus: s.nocStatus === "PROPOSED" ? "PROPOSED" : "APPROVED",
      },
    });
    const blockA = await db.societyBlock.create({
      data: { phaseId: phase1.id, name: "Block A", slug: "block-a" },
    });
    const blockB = await db.societyBlock.create({
      data: { phaseId: phase1.id, name: "Block B", slug: "block-b" },
    });

    // Generate a 5x5 grid of 25 plot polygons per society
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const pLat = s.lat + r * 0.0005;
        const pLng = s.lng + c * 0.0006;
        const plotNum = `${r < 3 ? "A" : "B"}-${101 + r * 5 + c}`;
        const plotType = c === 4 ? "COMMERCIAL" : r === 2 && c === 2 ? "PARK" : "RESIDENTIAL";
        const plot = await db.plotPolygon.create({
          data: {
            societyId: society.id,
            phaseId: phase1.id,
            blockId: r < 3 ? blockA.id : blockB.id,
            plotNumber: plotNum,
            plotType,
            areaSqFt: plotType === "COMMERCIAL" ? 1125 : 2250,
            dimensions: plotType === "COMMERCIAL" ? "25 x 45 ft" : "35 x 65 ft",
            layoutStatus: s.nocStatus === "PROPOSED" ? "PROPOSED" : "APPROVED",
            availability: (r + c) % 3 === 0 ? "LISTED" : "AVAILABLE",
            latitude: pLat + 0.00012,
            longitude: pLng + 0.00018,
            geometryJson: makeRectPolygon(pLng, pLat),
          },
        });
        seededPlots.push(plot);
      }
    }
  }

  // Nearby POIs for Sahiwal and Lahore
  await db.nearbyPoi.createMany({
    data: [
      { city: "Sahiwal", category: "SCHOOL", name: "Sahiwal Public School (Demo)", latitude: 30.672, longitude: 73.116 },
      { city: "Sahiwal", category: "HOSPITAL", name: "District Teaching Hospital Sahiwal", latitude: 30.664, longitude: 73.105 },
      { city: "Sahiwal", category: "PARK", name: "Farid Town Community Park", latitude: 30.676, longitude: 73.122 },
      { city: "Lahore", category: "HOSPITAL", name: "Lahore Central Hospital (Demo)", latitude: 31.468, longitude: 74.298 },
      { city: "Lahore", category: "SCHOOL", name: "Crescent Model Academy (Demo)", latitude: 31.459, longitude: 74.287 },
    ],
  });

  // 5. 5 Developer Projects with Phase -> Building -> Floor -> Unit inventory
  const projectCityData = [
    { name: "Sahiwal Oasis Towers (Demo)", city: "Sahiwal", locality: "Canal View Road", lat: 30.671, lng: 73.119, minP: 8500000, maxP: 24000000 },
    { name: "Lahore Meridian Square (Demo)", city: "Lahore", locality: "Gulberg III", lat: 31.512, lng: 74.348, minP: 18000000, maxP: 55000000 },
    { name: "Margalla View Residency (Demo)", city: "Islamabad", locality: "Sector E-11", lat: 33.696, lng: 72.978, minP: 22000000, maxP: 68000000 },
    { name: "Clifton Horizon Suites (Demo)", city: "Karachi", locality: "Clifton Block 4", lat: 24.813, lng: 67.029, minP: 25000000, maxP: 75000000 },
    { name: "Multan Silk Mall & Residences (Demo)", city: "Multan", locality: "Bosan Road", lat: 30.214, lng: 71.482, minP: 9500000, maxP: 32000000 },
  ];

  for (let i = 0; i < projectCityData.length; i++) {
    const pd = projectCityData[i]!;
    await db.developerProject.create({
      data: {
        organizationId: devOrgs[i]!.id,
        name: pd.name,
        slug: pd.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        city: pd.city,
        locality: pd.locality,
        description: `Flagship mixed-use residential and commercial project in ${pd.locality}, ${pd.city}. Demo project inventory with atomic unit reservation.`,
        nocNumber: `NOC-DEV-${2026 + i}`,
        nocAuthority: `${pd.city} Development Authority (Demo)`,
        nocStatus: "APPROVED",
        possessionDate: "December 2027",
        minPricePaisa: Money.fromRupees(pd.minP).paisa,
        maxPricePaisa: Money.fromRupees(pd.maxP).paisa,
        latitude: pd.lat,
        longitude: pd.lng,
        status: "ACTIVE",
        installments: {
          create: [
            { name: "36-Month Easy Plan", downPaymentPct: 20, possessionPct: 15, months: 36, notes: "Quarterly balloon optional" },
          ],
        },
        updates: {
          create: [
            { title: "Grey Structure Floor 4 Complete", summary: "RCC slab poured and inspected.", progressPct: 58 },
          ],
        },
        phases: {
          create: {
            name: "Phase 1",
            buildings: {
              create: {
                name: "Tower A",
                floors: {
                  create: [1, 2].map((fl) => ({
                    floorNumber: fl,
                    label: `Floor ${fl}`,
                    units: {
                      create: [1, 2, 3].map((u) => ({
                        unitCode: `T${i + 1}-${fl}0${u}`,
                        unitType: fl === 1 && u === 1 ? "SHOP" : "APARTMENT",
                        areaSqFt: 1100 + u * 250,
                        pricePaisa: Money.fromRupees(pd.minP + u * 2_500_000).paisa,
                        status: u === 3 && fl === 2 ? "SOLD" : "AVAILABLE",
                      })),
                    },
                  })),
                },
              },
            },
          },
        },
      },
    });
  }

  // 6. Seed 240 Realistic Listings (Sahiwal densely seeded ~90, plus Lahore, Islamabad, Rawalpindi, Multan, Faisalabad, Karachi)
  const cityPool = [
    { city: "Sahiwal", province: "Punjab", district: "Sahiwal", localities: ["Farid Town", "Shadman Town", "Sahiwal Green Enclave", "Canal View", "High Street", "Johar Town Sahiwal", "Fateh Sher Colony"], lat: 30.6682, lng: 73.1114 },
    { city: "Sahiwal", province: "Punjab", district: "Sahiwal", localities: ["Farid Town", "Chenab Model City", "Pakpattan Chowk", "Tariq Bin Ziad Colony"], lat: 30.662, lng: 73.118 },
    { city: "Sahiwal", province: "Punjab", district: "Sahiwal", localities: ["Sahiwal Green Enclave", "Girls College Road", "Circular Road"], lat: 30.674, lng: 73.124 },
    { city: "Lahore", province: "Punjab", district: "Lahore", localities: ["DHA Phase 6", "Johar Town", "Bahria Town", "Gulberg III", "Model Town"], lat: 31.5204, lng: 74.3587 },
    { city: "Islamabad", province: "Islamabad Capital Territory", district: "Islamabad", localities: ["Sector F-10", "Sector G-11", "DHA Phase 2", "Bahria Enclave", "Sector E-11"], lat: 33.6844, lng: 73.0479 },
    { city: "Rawalpindi", province: "Punjab", district: "Rawalpindi", localities: ["Bahria Town Phase 7", "Chaklala Scheme III", "Saddar", "Satellite Town"], lat: 33.5651, lng: 73.0169 },
    { city: "Multan", province: "Punjab", district: "Multan", localities: ["DHA Multan", "Model Town", "Bosan Road", "Gulgasht Colony"], lat: 30.1575, lng: 71.5249 },
    { city: "Faisalabad", province: "Punjab", district: "Faisalabad", localities: ["Peoples Colony", "Madina Town", "Lyallpur Crown Villas", "Canal Road"], lat: 31.4504, lng: 73.135 },
    { city: "Karachi", province: "Sindh", district: "Karachi South", localities: ["DHA Phase 8", "Clifton", "Gulshan-e-Iqbal", "PECHS"], lat: 24.8607, lng: 67.0011 },
  ];

  const templates = [
    { cat: "RESIDENTIAL", sub: "HOUSE", purpose: "SALE", unit: "MARLA", val: 10, price: 25_000_000, beds: 5, baths: 6, title: "10 Marla Residential House" },
    { cat: "RESIDENTIAL", sub: "HOUSE", purpose: "SALE", unit: "MARLA", val: 5, price: 14_500_000, beds: 3, baths: 4, title: "5 Marla Modern Double Storey House" },
    { cat: "RESIDENTIAL", sub: "FLAT", purpose: "SALE", unit: "SQFT", val: 1450, price: 18_000_000, beds: 3, baths: 3, title: "3-Bed Luxury Apartment" },
    { cat: "RESIDENTIAL", sub: "HOUSE", purpose: "RENT", unit: "MARLA", val: 10, price: 85_000, beds: 4, baths: 4, title: "10 Marla House for Rent" },
    { cat: "RESIDENTIAL", sub: "PORTION", purpose: "RENT", unit: "MARLA", val: 5, price: 42_000, beds: 2, baths: 2, title: "5 Marla Upper Portion for Rent" },
    { cat: "LAND", sub: "RESIDENTIAL_PLOT", purpose: "SALE", unit: "MARLA", val: 10, price: 9_500_000, beds: 0, baths: 0, title: "10 Marla Residential Plot" },
    { cat: "LAND", sub: "COMMERCIAL_PLOT", purpose: "SALE", unit: "MARLA", val: 4, price: 22_000_000, beds: 0, baths: 0, title: "4 Marla Main Boulevard Commercial Plot" },
    { cat: "COMMERCIAL", sub: "SHOP", purpose: "RENT", unit: "SQFT", val: 450, price: 65_000, beds: 0, baths: 1, title: "Ground Floor Commercial Shop" },
    { cat: "COMMERCIAL", sub: "OFFICE", purpose: "LEASE", unit: "SQFT", val: 1800, price: 145_000, beds: 0, baths: 2, title: "Corporate Office Floor" },
    { cat: "INDUSTRIAL", sub: "WAREHOUSE", purpose: "LEASE", unit: "KANAL", val: 2, price: 420_000, beds: 0, baths: 2, title: "2 Kanal Industrial Warehouse" },
    { cat: "SPECIAL_PURPOSE", sub: "HOSTEL", purpose: "SALE", unit: "MARLA", val: 12, price: 42_000_000, beds: 14, baths: 14, title: "12 Marla Purpose-Built Student Hostel" },
    { cat: "LAND", sub: "RESIDENTIAL_PLOT", purpose: "INSTALLMENTS", unit: "MARLA", val: 7, price: 6_800_000, beds: 0, baths: 0, title: "7 Marla Plot on Easy Installments" },
  ];

  let firstPublishedId = "";
  let expiredListingId = "";

  for (let idx = 1; idx <= 240; idx++) {
    const cityInfo = cityPool[idx % cityPool.length]!;
    const tpl = templates[idx % templates.length]!;
    const locality = cityInfo.localities[idx % cityInfo.localities.length]!;
    const listingCode = `ZS-2026-${String(idx).padStart(6, "0")}`;

    // Make #125 match the SRS §28 exact example!
    const isSrsExample = idx === 125;
    const title = isSrsExample
      ? "10 Marla Residential House"
      : `${tpl.title} in ${locality}, ${cityInfo.city}`;
    const subType = isSrsExample ? "HOUSE" : tpl.sub;
    const category = isSrsExample ? "RESIDENTIAL" : tpl.cat;
    const purpose = isSrsExample ? "SALE" : tpl.purpose;
    const cityName = isSrsExample ? "Sahiwal" : cityInfo.city;
    const provinceName = isSrsExample ? "Punjab" : cityInfo.province;
    const priceRupees = isSrsExample
      ? 25_000_000
      : Math.round(tpl.price * (0.85 + ((idx % 7) * 0.06)));
    const areaValue = isSrsExample ? 10 : tpl.val;
    const areaUnit = (isSrsExample ? "MARLA" : tpl.unit) as "MARLA" | "SQFT" | "KANAL";
    const beds = isSrsExample ? 5 : tpl.beds;
    const baths = isSrsExample ? 6 : tpl.baths;

    const status =
      idx <= 215
        ? "PUBLISHED"
        : idx <= 225
          ? "SUBMITTED"
          : idx <= 232
            ? "EXPIRED"
            : idx <= 236
              ? "SOLD_RENTED"
              : "DRAFT";

    const useAgent = idx % 3 !== 0;
    const authorId = useAgent ? (idx % 2 === 0 ? agent1.id : agent2.id) : seller.id;
    const orgId = useAgent ? (idx % 2 === 0 ? agencies[0]!.id : agencies[1]!.id) : null;
    const soc = seededSocieties.find((s) => s.city === cityName);
    const linkedPlot = soc ? seededPlots.find((p) => p.societyId === soc.id && p.availability === "LISTED") : undefined;

    const jitterLat = (cityInfo.lat) + (((idx % 13) - 6) * 0.0025);
    const jitterLng = (cityInfo.lng) + (((idx % 11) - 5) * 0.0025);
    const pricePaisa = Money.fromRupees(priceRupees).paisa;
    const now = new Date();

    const createdProp = await db.property.create({
      data: {
        ownerId: authorId,
        category,
        subType,
        province: provinceName,
        district: cityInfo.district,
        city: cityName,
        locality,
        latitude: jitterLat,
        longitude: jitterLng,
        areaValue,
        areaUnit,
        marlaStandardSqFt: 225,
        normalizedAreaSqFt: toSquareFeet(areaValue, areaUnit, 225),
        bedrooms: beds,
        bathrooms: baths,
        condition: idx % 4 === 0 ? "BRAND_NEW" : "GOOD",
        ownershipType: "FREEHOLD",
        possessionStatus: purpose === "INSTALLMENTS" ? "ON_INSTALLMENTS" : "READY",
        amenitiesJson: JSON.stringify(
          beds > 0
            ? ["Parking", "24/7 Security", "Mosque Nearby", "Park Facing"]
            : ["Corner Option", "Main Road Access", "Underground Utilities"],
        ),
      },
    });

    const listing = await db.listing.create({
      data: {
        listingCode,
        propertyId: createdProp.id,
        authorId,
        organizationId: orgId,
        societyId: soc?.id ?? null,
        plotId: linkedPlot?.id ?? null,
        reviewedById: status === "PUBLISHED" || status === "EXPIRED" || status === "SOLD_RENTED" ? verifier.id : null,
        purpose,
        title,
        titleUr: `${cityName} میں ${title}`,
        description: `Well-located ${title} featuring solid construction, paved street access, and proximity to schools and parks in ${locality}, ${cityName}. Demo listing for ZAMEENZONE testing.`,
        pricePaisa,
        negotiable: idx % 2 === 0,
        rentFrequency: purpose === "RENT" || purpose === "LEASE" ? "MONTHLY" : null,
        relationshipToProp: useAgent ? "AUTHORIZED_AGENT" : "OWNER",
        authorityDeclared: true,
        status,
        isSponsored: status === "PUBLISHED" && idx <= 12,
        sponsoredTier: status === "PUBLISHED" && idx <= 12 ? (idx <= 4 ? "PREMIUM" : "FEATURED") : null,
        viewsCount: 25 + (idx * 7) % 340,
        enquiriesCount: idx % 9,
        publishedAt: status === "PUBLISHED" ? new Date(now.getTime() - (idx % 30) * 86400000) : null,
        expiresAt:
          status === "PUBLISHED"
            ? new Date(now.getTime() + 45 * 86400000)
            : status === "EXPIRED"
              ? new Date(now.getTime() - 5 * 86400000)
              : null,
        media: {
          create: {
            type: "PHOTO",
            url: generatePropertySvgDataUri({ title, subType, city: cityName }),
            storageKey: `synthetic/${listingCode}.svg`,
            mimeType: "image/svg+xml",
            sizeBytes: 1024,
            caption: title,
          },
        },
        priceHistory: {
          create: [
            { pricePaisa: (pricePaisa * 104n) / 100n, changedBy: authorId, createdAt: new Date(now.getTime() - 20 * 86400000) },
            { pricePaisa, changedBy: authorId },
          ],
        },
        statusHistory: {
          create: {
            fromStatus: "UNDER_REVIEW",
            toStatus: status,
            actorId: status === "PUBLISHED" ? verifier.id : authorId,
            reason: `Seeded in ${status} state`,
          },
        },
      },
    });

    if (idx === 1) firstPublishedId = listing.id;
    if (status === "EXPIRED" && !expiredListingId) expiredListingId = listing.id;

    // Grant verification badges to SRS example and every 3rd published listing
    if (status === "PUBLISHED" && (isSrsExample || idx % 3 === 0)) {
      const vReq = await db.verificationRequest.create({
        data: {
          requesterId: authorId,
          listingId: listing.id,
          organizationId: orgId,
          assignedOfficerId: verifier.id,
          targetLevel: "DOCUMENT_REVIEWED",
          status: "APPROVED_BADGE",
          notes: "Seeded demo verification review complete",
          expiresAt: new Date(now.getTime() + 180 * 86400000),
          evidences: {
            create: {
              docType: "FARD",
              storageKey: "private/seeded-fard-demo.pdf",
              mimeType: "application/pdf",
              ocrSummary: "Demo Fard document reviewed",
            },
          },
          decisions: {
            create: { officerId: verifier.id, decision: "APPROVE", notes: "Evidence matches listing particulars" },
          },
        },
      });
      await db.badgeGrant.create({
        data: {
          requestId: vReq.id,
          targetType: "LISTING",
          targetId: listing.id,
          badgeLevel: "DOCUMENT_REVIEWED",
          scopeNote: "Submitted property documents examined (does not certify legal title)",
          expiresAt: new Date(now.getTime() + 180 * 86400000),
        },
      });
    }
  }

  // 7. Packages, Coupons, System Config, Feature Flags
  const freePlan = await db.packagePlan.create({
    data: {
      code: "FREE",
      name: "Free Starter",
      nameUr: "فری اسٹارٹر",
      monthlyPaisa: 0n,
      listingQuota: 3,
      promoCredits: 0,
      crmEnabled: false,
    },
  });
  const proPlan = await db.packagePlan.create({
    data: {
      code: "PROFESSIONAL",
      name: "Professional Agent",
      nameUr: "پروفیشنل ایجنٹ",
      monthlyPaisa: Money.fromRupees(6500).paisa,
      listingQuota: 25,
      promoCredits: 3,
      crmEnabled: true,
      employeesLimit: 2,
      bulkUpload: true,
    },
  });
  const agencyPlan = await db.packagePlan.create({
    data: {
      code: "AGENCY",
      name: "Agency Suite",
      nameUr: "ایجنسی سوئٹ",
      monthlyPaisa: Money.fromRupees(18000).paisa,
      listingQuota: 150,
      promoCredits: 12,
      crmEnabled: true,
      branchesLimit: 5,
      employeesLimit: 20,
      bulkUpload: true,
    },
  });
  await db.packagePlan.create({
    data: {
      code: "ENTERPRISE",
      name: "Enterprise & Developer",
      nameUr: "انٹرپرائز اور ڈویلپر",
      monthlyPaisa: Money.fromRupees(45000).paisa,
      listingQuota: 1000,
      promoCredits: 40,
      crmEnabled: true,
      branchesLimit: 25,
      employeesLimit: 100,
      bulkUpload: true,
      apiAccess: true,
    },
  });

  await db.subscription.create({
    data: {
      userId: agent1.id,
      organizationId: agencies[0]!.id,
      planId: agencyPlan.id,
      status: "ACTIVE",
      creditsLeft: 10,
      endsAt: new Date(Date.now() + 30 * 86400000),
    },
  });

  await db.coupon.createMany({
    data: [
      { code: "SAHIWAL20", discountPct: 20, maxUses: 500 },
      { code: "WELCOME10", discountPct: 10, maxUses: 1000 },
    ],
  });

  await db.systemConfig.createMany({
    data: [
      { key: "billing_tax_pct", valueJson: JSON.stringify({ pct: 16 }), category: "TAX" },
      {
        key: "calculator_tax_rates",
        valueJson: JSON.stringify({
          stampDutyPct: 2,
          cvtPct: 1,
          tmaFeePct: 1,
          filerAdvanceTaxPct: 3,
          nonFilerAdvanceTaxPct: 10.5,
          cgtPct: 15,
          agentCommissionPct: 2,
          constructionRatePerSqFt: 4800,
          isIllustrativeDefault: true,
        }),
        category: "CALCULATOR",
      },
      { key: "default_marla_sqft", valueJson: JSON.stringify({ value: 225 }), category: "GENERAL" },
    ],
  });

  await db.featureFlag.createMany({
    data: [
      { key: "ai_avm_enabled", enabled: true, description: "Enable AI Automated Valuation Model" },
      { key: "nl_search_enabled", enabled: true, description: "Enable Natural Language & Urdu search parsing" },
      { key: "plot_finder_heatmap", enabled: true, description: "Enable GIS Price Heatmap layer" },
      { key: "unit_reservations_enabled", enabled: true, description: "Enable atomic project unit reservations" },
    ],
  });

  // 8. Market Indices (SRS §18 exact illustrative series 2021-2026)
  const indexSeries: Array<[string, number[]]> = [
    ["Lahore", [100, 120, 135, 148, 162, 180]],
    ["Islamabad", [100, 125, 145, 160, 175, 190]],
    ["Karachi", [100, 112, 125, 135, 148, 163]],
    ["Sahiwal", [100, 108, 119, 130, 144, 158]],
  ];
  for (const [city, vals] of indexSeries) {
    for (let y = 0; y < vals.length; y++) {
      await db.marketIndex.create({
        data: { city, year: 2021 + y, indexValue: vals[y]!, sampleSize: 45 + y * 8, isDemo: true },
      });
    }
  }

  // 9. Engagement, CRM, Support, Reviews, Tenancy, CMS & Legal Drafts
  if (firstPublishedId) {
    await db.favorite.create({ data: { userId: customer.id, listingId: firstPublishedId } });
    await db.enquiry.create({
      data: {
        listingId: firstPublishedId,
        senderId: customer.id,
        senderName: customer.fullName,
        senderEmail: customer.email,
        senderPhone: customer.phone,
        message: "Is this Sahiwal property available for a weekend site visit?",
        status: "ACKNOWLEDGED",
      },
    });
    await db.conversation.create({
      data: {
        listingId: firstPublishedId,
        userAId: customer.id,
        userBId: agent1.id,
        subject: "Enquiry regarding Sahiwal property",
        messages: {
          create: [
            { senderId: customer.id, body: "Assalam-o-Alaikum, could you share possession details?" },
            { senderId: agent1.id, body: "Walaikum Assalam, possession is ready and documents are available for review." },
          ],
        },
      },
    });
    await db.appointment.create({
      data: {
        listingId: firstPublishedId,
        buyerId: customer.id,
        hostId: agent1.id,
        mode: "IN_PERSON",
        scheduledFor: new Date(Date.now() + 2 * 86400000),
        status: "CONFIRMED",
      },
    });
    await db.propertyOffer.create({
      data: {
        listingId: firstPublishedId,
        buyerId: customer.id,
        amountPaisa: Money.fromRupees(24_000_000).paisa,
        terms: "Non-binding indicative offer subject to Fard verification",
        isBinding: false,
        status: "SUBMITTED",
      },
    });
  }

  // CRM leads for Agency 1 (Sahiwal Crescent) and Agency 2 (Lahore Meridian)
  const crmCust1 = await db.crmCustomer.create({
    data: { organizationId: agencies[0]!.id, fullName: "Salman Tariq", email: "salman@example.pk", phone: "+923005551111" },
  });
  await db.lead.createMany({
    data: [
      { organizationId: agencies[0]!.id, customerId: crmCust1.id, assignedToId: agent1.id, title: "10 Marla Sahiwal Buyer", stage: "QUALIFIED", score: 85, budgetPaisa: Money.fromRupees(25_000_000).paisa },
      { organizationId: agencies[0]!.id, customerId: crmCust1.id, assignedToId: agent1.id, title: "Commercial Shop Lease Enquiry", stage: "VISIT", score: 78, budgetPaisa: Money.fromRupees(75_000).paisa },
      { organizationId: agencies[1]!.id, assignedToId: agent2.id, title: "Lahore DHA Phase 6 Buyer (Confidential Agency 2)", stage: "NEGOTIATION", score: 90, budgetPaisa: Money.fromRupees(65_000_000).paisa },
    ],
  });

  await db.review.createMany({
    data: [
      { authorId: customer.id, targetType: "AGENCY", targetId: agencies[0]!.id, rating: 5, title: "Transparent Sahiwal Advisory", body: "Verified documentation walkthrough and punctual site visit.", verifiedInteraction: true, status: "PUBLISHED" },
      { authorId: seller.id, targetType: "DEVELOPER", targetId: devOrgs[0]!.id, rating: 4, title: "Clear Installment Schedule", body: "Clear milestone updates on construction progress.", verifiedInteraction: false, status: "PUBLISHED" },
    ],
  });

  await db.supportTicket.create({
    data: {
      ticketCode: "SUP-2026-00001",
      requesterId: customer.id,
      assigneeId: supportUser.id,
      category: "VERIFICATION",
      priority: "MEDIUM",
      status: "IN_PROGRESS",
      subject: "Question on Document Reviewed badge scope",
      slaDueAt: new Date(Date.now() + 24 * 3600 * 1000),
      messages: {
        create: { senderId: customer.id, body: "Does Document Reviewed certify legal title with PLRA?" },
      },
    },
  });

  // CMS Content: News, Area Guides, FAQs, Draft Legal Pages
  await db.cmsContent.createMany({
    data: [
      {
        type: "NEWS",
        slug: "sahiwal-pilot-launch-2026",
        title: "ZAMEENZONE Launches Sahiwal Pilot Marketplace & Plot Finder",
        titleUr: "زمین زون کا ساہیوال پائلٹ مارکیٹ پلیس اور پلاٹ فائنڈر کا آغاز",
        summary: "Verified listings, Urdu RTL support, and GIS society boundaries now live for Sahiwal.",
        body: "ZAMEENZONE brings transparent property discovery, scoped verification badges, and interactive GIS plot mapping to Sahiwal as its inaugural pilot city before expanding nationwide.",
        status: "PUBLISHED",
        authorId: cmsEditor.id,
        approvedById: admin.id,
      },
      {
        type: "AREA_GUIDE",
        slug: "area-guide-sahiwal-farid-town",
        title: "Area Guide: Farid Town & Canal View, Sahiwal",
        titleUr: "علاقائی گائیڈ: فرید ٹاؤن اور کینال ویو، ساہیوال",
        summary: "Residential and commercial overview of Sahiwal's established neighborhoods.",
        body: "Farid Town remains one of Sahiwal's most sought-after residential localities with access to schools, hospitals, and commercial markets.",
        status: "PUBLISHED",
        authorId: cmsEditor.id,
        approvedById: admin.id,
      },
      {
        type: "FAQ",
        slug: "faq-verification-badges",
        title: "How do ZAMEENZONE verification badges work?",
        body: "Badges are strictly scoped across 7 levels (Contact Authenticated, Identity Verified, Business Verified, Document Reviewed, Location Verified, Physically Inspected, Authority Confirmed). Badges do not replace official land registry verification.",
        status: "PUBLISHED",
        authorId: cmsEditor.id,
        approvedById: admin.id,
      },
      {
        type: "LEGAL",
        slug: "terms",
        title: "Terms of Service (DRAFT — Requires Legal Review)",
        body: "DRAFT — REQUIRES LEGAL REVIEW BEFORE LAUNCH.\n\nThese placeholder terms govern use of the ZAMEENZONE website. Property listings, maps, and AI estimates are informational only and do not constitute legal ownership certification or financial advice.",
        status: "PUBLISHED",
        authorId: cmsEditor.id,
      },
      {
        type: "LEGAL",
        slug: "privacy",
        title: "Privacy Notice (DRAFT — Requires Legal Review)",
        body: "DRAFT — REQUIRES LEGAL REVIEW BEFORE LAUNCH.\n\nZAMEENZONE encrypts CNIC/passport numbers at rest, masks sensitive identifiers in the UI, and honors data export and lawful deletion requests subject to active legal holds.",
        status: "PUBLISHED",
        authorId: cmsEditor.id,
      },
      {
        type: "LEGAL",
        slug: "refunds",
        title: "Refund & Complaints Policy (DRAFT — Requires Legal Review)",
        body: "DRAFT — REQUIRES LEGAL REVIEW BEFORE LAUNCH.\n\nAll fees and taxes are disclosed prior to checkout. Eligible refunds require Finance officer review and dual approval, and never exceed the captured payment amount.",
        status: "PUBLISHED",
        authorId: cmsEditor.id,
      },
    ],
  });

  // Seed one sample Tenancy for seller
  const sellerProp = await db.property.findFirst({ where: { ownerId: seller.id } });
  if (sellerProp) {
    await db.tenancy.create({
      data: {
        propertyId: sellerProp.id,
        landlordId: seller.id,
        tenantId: customer.id,
        tenantName: customer.fullName,
        tenantPhone: customer.phone ?? "+923001110001",
        monthlyRentPaisa: Money.fromRupees(65000).paisa,
        depositPaisa: Money.fromRupees(130000).paisa,
        startDate: new Date(Date.now() - 30 * 86400000),
        endDate: new Date(Date.now() + 335 * 86400000),
        rentSchedules: {
          create: [
            { dueDate: new Date(), amountPaisa: Money.fromRupees(65000).paisa, status: "DUE" },
            { dueDate: new Date(Date.now() + 30 * 86400000), amountPaisa: Money.fromRupees(65000).paisa, status: "DUE" },
          ],
        },
        deposits: { create: { amountPaisa: Money.fromRupees(130000).paisa, status: "HELD" } },
      },
    });
  }

  // Pending verification case for verifier portal queue
  if (firstPublishedId) {
    await db.verificationRequest.create({
      data: {
        requesterId: seller.id,
        listingId: firstPublishedId,
        assignedOfficerId: verifier.id,
        targetLevel: "PHYSICALLY_INSPECTED",
        status: "OFFICER_REVIEW",
        riskScore: 15,
        notes: "Awaiting field verification officer sign-off",
        evidences: {
          create: {
            docType: "REGISTRY",
            storageKey: "private/demo-registry-pending.pdf",
            mimeType: "application/pdf",
            ocrSummary: "Demo Registry #125-SWL",
          },
        },
      },
    });
  }

  // Seed one captured invoice/payment for finance portal
  const inv = await db.invoice.create({
    data: {
      invoiceNumber: "INV-2026-DEMO01",
      userId: agent1.id,
      organizationId: agencies[0]!.id,
      purpose: "SUBSCRIPTION",
      referenceId: agencyPlan.id,
      subtotalPaisa: Money.fromRupees(18000).paisa,
      taxPaisa: Money.fromRupees(2880).paisa,
      totalPaisa: Money.fromRupees(20880).paisa,
      feeBreakdownJson: JSON.stringify({ subtotalRupees: 18000, taxPct: 16, taxRupees: 2880, totalRupees: 20880 }),
      status: "PAID",
      payments: {
        create: {
          idempotencyKey: "SEED-IDEMP-001",
          gateway: "SANDBOX_CARD",
          gatewayRef: "SBX-SEED-001",
          capturedPaisa: Money.fromRupees(20880).paisa,
          status: "CAPTURED",
          webhookProcessed: true,
          receiptNumber: "RCPT-SEED-001",
        },
      },
    },
  });

  // Initial hash-chained audit entry
  await writeAuditLog({
    actorId: admin.id,
    actorRole: "ADMIN",
    action: "SYSTEM_SEEDED",
    resourceType: "System",
    resourceId: inv.id,
    payload: { listingsSeeded: 240, societiesSeeded: 6, agenciesSeeded: 20, freePlanId: freePlan.id, proPlanId: proPlan.id, finance2Id: finance2.id, financeId: finance.id },
  });

  console.log("Seed completed: 240 listings, 20 agencies, 5 projects, 6 fictional societies (150 plots), 14 users.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
