import fs from "node:fs";
import path from "node:path";
import { db } from "../src/lib/db";
import { Money } from "../src/lib/money";
import { ROLES, STAFF_ROLES } from "../src/lib/constants";

const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

async function seedGeography() {
  const pk = await db.locationNode.upsert({
    where: { slug: "pakistan" },
    create: {
      level: "COUNTRY",
      name: "Pakistan",
      nameUr: "پاکستان",
      slug: "pakistan",
      latitude: 30.3753,
      longitude: 69.3451,
    },
    update: { name: "Pakistan", nameUr: "پاکستان", latitude: 30.3753, longitude: 69.3451 },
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
        { name: "Gujranwala", nameUr: "گوجرانوالہ", slug: "gujranwala", lat: 32.1877, lng: 74.1945 },
        { name: "Sialkot", nameUr: "سیالکوٹ", slug: "sialkot", lat: 32.4945, lng: 74.5229 },
        { name: "Bahawalpur", nameUr: "بہاولپور", slug: "bahawalpur", lat: 29.3544, lng: 71.6911 },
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
        { name: "Sukkur", nameUr: "سکھر", slug: "sukkur", lat: 27.7052, lng: 68.8574 },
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
      cities: [
        { name: "Quetta", nameUr: "کوئٹہ", slug: "quetta", lat: 30.1798, lng: 66.975 },
        { name: "Gwadar", nameUr: "گوادر", slug: "gwadar", lat: 25.1264, lng: 62.3225 },
      ],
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
    const pNode = await db.locationNode.upsert({
      where: { slug: prov.slug },
      create: { parentId: pk.id, level: "PROVINCE", name: prov.name, nameUr: prov.nameUr, slug: prov.slug },
      update: { parentId: pk.id, name: prov.name, nameUr: prov.nameUr },
    });
    for (const c of prov.cities) {
      const dNode = await db.locationNode.upsert({
        where: { slug: `${c.slug}-district` },
        create: { parentId: pNode.id, level: "DISTRICT", name: `${c.name} District`, slug: `${c.slug}-district` },
        update: { parentId: pNode.id, name: `${c.name} District` },
      });
      await db.locationNode.upsert({
        where: { slug: c.slug },
        create: {
          parentId: dNode.id,
          level: "CITY",
          name: c.name,
          nameUr: c.nameUr,
          slug: c.slug,
          latitude: c.lat,
          longitude: c.lng,
        },
        update: {
          parentId: dNode.id,
          name: c.name,
          nameUr: c.nameUr,
          latitude: c.lat,
          longitude: c.lng,
        },
      });
    }
  }
}

async function seedTaxonomy() {
  const rows: Array<{
    kind: string;
    code: string;
    labelEn: string;
    labelUr: string;
    parentCode?: string;
    metaJson?: string;
    sortOrder: number;
  }> = [
    // Purposes
    { kind: "PURPOSE", code: "SALE", labelEn: "Buy / Sale", labelUr: "فروخت / خریدیں", sortOrder: 1 },
    { kind: "PURPOSE", code: "RENT", labelEn: "Rent", labelUr: "کرایہ", sortOrder: 2 },
    { kind: "PURPOSE", code: "LEASE", labelEn: "Lease", labelUr: "لیز", sortOrder: 3 },
    { kind: "PURPOSE", code: "INSTALLMENTS", labelEn: "Installments", labelUr: "اقساط", sortOrder: 4 },
    { kind: "PURPOSE", code: "PLOT_FILE", labelEn: "Plot File", labelUr: "پلاٹ فائل", sortOrder: 5 },

    // Categories
    { kind: "CATEGORY", code: "RESIDENTIAL", labelEn: "Residential", labelUr: "رہائشی", sortOrder: 1 },
    { kind: "CATEGORY", code: "COMMERCIAL", labelEn: "Commercial", labelUr: "کمرشل", sortOrder: 2 },
    { kind: "CATEGORY", code: "LAND", labelEn: "Land / Plots", labelUr: "اراضی / پلاٹ", sortOrder: 3 },
    { kind: "CATEGORY", code: "INDUSTRIAL", labelEn: "Industrial", labelUr: "صنعتی", sortOrder: 4 },
    { kind: "CATEGORY", code: "SPECIAL_PURPOSE", labelEn: "Special Purpose", labelUr: "خصوصی مقاصد", sortOrder: 5 },

    // Subtypes
    { kind: "SUBTYPE", code: "HOUSE", labelEn: "House", labelUr: "گھر", parentCode: "RESIDENTIAL", sortOrder: 1 },
    { kind: "SUBTYPE", code: "FLAT", labelEn: "Flat / Apartment", labelUr: "فلیٹ", parentCode: "RESIDENTIAL", sortOrder: 2 },
    { kind: "SUBTYPE", code: "UPPER_PORTION", labelEn: "Upper Portion", labelUr: "اوپری پورشن", parentCode: "RESIDENTIAL", sortOrder: 3 },
    { kind: "SUBTYPE", code: "LOWER_PORTION", labelEn: "Lower Portion", labelUr: "نچلا پورشن", parentCode: "RESIDENTIAL", sortOrder: 4 },
    { kind: "SUBTYPE", code: "FARMHOUSE", labelEn: "Farmhouse", labelUr: "فارم ہاؤس", parentCode: "RESIDENTIAL", sortOrder: 5 },
    { kind: "SUBTYPE", code: "RESIDENTIAL_PLOT", labelEn: "Residential Plot", labelUr: "رہائشی پلاٹ", parentCode: "LAND", sortOrder: 6 },
    { kind: "SUBTYPE", code: "COMMERCIAL_PLOT", labelEn: "Commercial Plot", labelUr: "کمرشل پلاٹ", parentCode: "LAND", sortOrder: 7 },
    { kind: "SUBTYPE", code: "AGRICULTURAL_LAND", labelEn: "Agricultural Land", labelUr: "زرعی زمین", parentCode: "LAND", sortOrder: 8 },
    { kind: "SUBTYPE", code: "SHOP", labelEn: "Shop", labelUr: "دکان", parentCode: "COMMERCIAL", sortOrder: 9 },
    { kind: "SUBTYPE", code: "OFFICE", labelEn: "Office", labelUr: "دفتر", parentCode: "COMMERCIAL", sortOrder: 10 },
    { kind: "SUBTYPE", code: "PLAZA", labelEn: "Plaza / Building", labelUr: "پلازہ", parentCode: "COMMERCIAL", sortOrder: 11 },
    { kind: "SUBTYPE", code: "WAREHOUSE", labelEn: "Warehouse", labelUr: "گودام", parentCode: "INDUSTRIAL", sortOrder: 12 },

    // Amenities
    { kind: "AMENITY", code: "PARKING", labelEn: "Parking", labelUr: "پارکنگ", sortOrder: 1 },
    { kind: "AMENITY", code: "SECURITY_24_7", labelEn: "24/7 Security", labelUr: "سیکیورٹی", sortOrder: 2 },
    { kind: "AMENITY", code: "CORNER", labelEn: "Corner", labelUr: "کارنر", sortOrder: 3 },
    { kind: "AMENITY", code: "PARK_FACING", labelEn: "Park Facing", labelUr: "پارک فیسنگ", sortOrder: 4 },
    { kind: "AMENITY", code: "SOLAR", labelEn: "Solar Backup", labelUr: "سولر بیک اپ", sortOrder: 5 },
    { kind: "AMENITY", code: "GAS", labelEn: "Sui Gas", labelUr: "سوئی گیس", sortOrder: 6 },
    { kind: "AMENITY", code: "ELECTRICITY", labelEn: "Electricity", labelUr: "بجلی", sortOrder: 7 },
    { kind: "AMENITY", code: "WATER", labelEn: "Water Supply", labelUr: "پانی کی سہولت", sortOrder: 8 },

    // Marla / Kanal standards
    {
      kind: "MARLA_STANDARD",
      code: "MARLA_225",
      labelEn: "225 sq ft / Marla (Standard)",
      labelUr: "225 مربع فٹ فی مرلہ",
      metaJson: JSON.stringify({ sqFtPerMarla: 225, marlasPerKanal: 20 }),
      sortOrder: 1,
    },
    {
      kind: "MARLA_STANDARD",
      code: "MARLA_250",
      labelEn: "250 sq ft / Marla (CDA / Bahria)",
      labelUr: "250 مربع فٹ فی مرلہ",
      metaJson: JSON.stringify({ sqFtPerMarla: 250, marlasPerKanal: 20 }),
      sortOrder: 2,
    },
    {
      kind: "MARLA_STANDARD",
      code: "MARLA_272_25",
      labelEn: "272.25 sq ft / Marla (Revenue)",
      labelUr: "272.25 مربع فٹ فی مرلہ",
      metaJson: JSON.stringify({ sqFtPerMarla: 272.25, marlasPerKanal: 20 }),
      sortOrder: 3,
    },
  ];

  for (const row of rows) {
    await db.propertyTaxonomy.upsert({
      where: { kind_code: { kind: row.kind, code: row.code } },
      create: {
        kind: row.kind,
        code: row.code,
        labelEn: row.labelEn,
        labelUr: row.labelUr,
        parentCode: row.parentCode ?? null,
        metaJson: row.metaJson ?? "{}",
        sortOrder: row.sortOrder,
        active: true,
      },
      update: {
        labelEn: row.labelEn,
        labelUr: row.labelUr,
        parentCode: row.parentCode ?? null,
        metaJson: row.metaJson ?? "{}",
        sortOrder: row.sortOrder,
      },
    });
  }
}

async function seedPackagesAndConfig() {
  const plans = [
    {
      code: "FREE",
      name: "Starter Free",
      nameUr: "مفت پلان",
      monthlyPaisa: 0n,
      listingQuota: 3,
      promoCredits: 0,
      crmEnabled: false,
      branchesLimit: 0,
      employeesLimit: 0,
      bulkUpload: false,
      apiAccess: false,
    },
    {
      code: "PROFESSIONAL",
      name: "Pro Agent",
      nameUr: "پرو ایجنٹ",
      monthlyPaisa: Money.fromRupees(5000).paisa,
      listingQuota: 25,
      promoCredits: 3,
      crmEnabled: true,
      branchesLimit: 1,
      employeesLimit: 5,
      bulkUpload: false,
      apiAccess: false,
    },
    {
      code: "AGENCY",
      name: "Agency Growth",
      nameUr: "ایجنسی گروتھ",
      monthlyPaisa: Money.fromRupees(15000).paisa,
      listingQuota: 100,
      promoCredits: 12,
      crmEnabled: true,
      branchesLimit: 5,
      employeesLimit: 25,
      bulkUpload: true,
      apiAccess: false,
    },
    {
      code: "ENTERPRISE",
      name: "Developer & Enterprise",
      nameUr: "انٹرپرائز",
      monthlyPaisa: Money.fromRupees(45000).paisa,
      listingQuota: 500,
      promoCredits: 40,
      crmEnabled: true,
      branchesLimit: 25,
      employeesLimit: 100,
      bulkUpload: true,
      apiAccess: true,
    },
  ];

  for (const p of plans) {
    await db.packagePlan.upsert({
      where: { code: p.code },
      create: p,
      update: {
        name: p.name,
        nameUr: p.nameUr,
        monthlyPaisa: p.monthlyPaisa,
        listingQuota: p.listingQuota,
        promoCredits: p.promoCredits,
        crmEnabled: p.crmEnabled,
        branchesLimit: p.branchesLimit,
        employeesLimit: p.employeesLimit,
        bulkUpload: p.bulkUpload,
        apiAccess: p.apiAccess,
      },
    });
  }

  const configs = [
    {
      key: "roles_permissions_matrix",
      category: "GENERAL",
      valueJson: JSON.stringify({
        roles: ROLES,
        staffRoles: STAFF_ROLES,
        dualApprovalRequiredFor: ["REFUND_PAYMENT", "GRANT_PRIVILEGED_ROLE", "REVOKE_BADGE"],
      }),
    },
    {
      key: "calculator_tax_rates",
      category: "TAX",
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
    },
    {
      key: "billing_tax_pct",
      category: "TAX",
      valueJson: JSON.stringify({ pct: 16 }),
    },
    {
      key: "listing_validity_days",
      category: "GENERAL",
      valueJson: JSON.stringify({ defaultDays: 30, reconfirmationDays: 30 }),
    },
    {
      key: "admin_ip_allowlist",
      category: "GENERAL",
      valueJson: JSON.stringify({ enabled: false, cidrs: [] }),
    },
    {
      key: "bank_transfer_instructions",
      category: "FEE",
      valueJson: JSON.stringify({
        enabled: true,
        bankName: "Configure in Admin Config",
        accountTitle: "ZAMEENZONE (Pvt) Ltd",
        iban: "PK00XXXX0000000000000000",
        instructions: "Upload your deposit slip / IBFT receipt for Finance verification.",
      }),
    },
  ];

  for (const cfg of configs) {
    await db.systemConfig.upsert({
      where: { key: cfg.key },
      create: cfg,
      update: {},
    });
  }

  const flags = [
    { key: "ai_avm_enabled", enabled: true, description: "Enable AI Automated Valuation Model (requires >= 3 comparables)" },
    { key: "nl_search_enabled", enabled: true, description: "Enable Natural Language & Urdu/Roman Urdu search parsing" },
    { key: "plot_finder_heatmap", enabled: true, description: "Enable GIS price heatmap overlay" },
    { key: "unit_reservations_enabled", enabled: true, description: "Enable atomic unit reservations for developer projects" },
    { key: "sms_otp_enabled", enabled: false, description: "Enable SMS/WhatsApp OTP delivery when SMS provider is configured" },
    { key: "payments_live", enabled: false, description: "Enable live payment gateway checkout (sandbox remains labeled when false)" },
    { key: "manual_bank_payments_enabled", enabled: true, description: "Allow manual bank transfer receipt upload and Finance verification" },
  ];

  for (const f of flags) {
    await db.featureFlag.upsert({
      where: { key: f.key },
      create: f,
      update: {},
    });
  }
}

async function seedLegalDraftsAndFaqs() {
  const contents = [
    {
      type: "LEGAL",
      slug: "terms",
      title: "Terms of Service (DRAFT — Requires Legal Review)",
      titleUr: "شرائط و ضوابط (مسودہ)",
      body: "DRAFT — REQUIRES LEGAL REVIEW BEFORE COMMERCIAL LAUNCH.\n\n1. ZAMEENZONE operates as an informational property advertising and management platform.\n2. Property ads, maps, verification badges, and AI valuations do not constitute legal title certification or financial advice.\n3. Users must verify Fard, Registry, Allotment, and NOC records directly with the relevant authority before transacting.",
      status: "PUBLISHED",
    },
    {
      type: "LEGAL",
      slug: "privacy",
      title: "Privacy Notice (DRAFT — Requires Legal Review)",
      titleUr: "رازداری کا نوٹس (مسودہ)",
      body: "DRAFT — REQUIRES LEGAL REVIEW BEFORE COMMERCIAL LAUNCH.\n\n1. Sensitive identity records (CNIC/Passport) are encrypted at rest and masked in operational UIs.\n2. Users may export personal data or request account deletion from their dashboard (subject to active legal holds).",
      status: "PUBLISHED",
    },
    {
      type: "LEGAL",
      slug: "refunds",
      title: "Refund & Complaints Policy (DRAFT — Requires Legal Review)",
      titleUr: "واپسی اور شکایات کی پالیسی (مسودہ)",
      body: "DRAFT — REQUIRES LEGAL REVIEW BEFORE COMMERCIAL LAUNCH.\n\n1. Refunds are capped at the remaining captured payment amount and require dual approval by Finance officers.\n2. Support tickets include tracked SLA response targets.",
      status: "PUBLISHED",
    },
    {
      type: "FAQ",
      slug: "faq-marla-standards",
      title: "Which Marla standards are supported on ZAMEENZONE?",
      titleUr: "زمین زون پر کون سے مرلہ معیارات سپورٹ کیے جاتے ہیں؟",
      body: "ZAMEENZONE supports 225 sq ft/Marla (standard urban), 250 sq ft/Marla (CDA/Bahria), and 272.25 sq ft/Marla (Revenue record). Every property is normalized to square feet for fair search comparisons.",
      status: "PUBLISHED",
    },
    {
      type: "FAQ",
      slug: "faq-verification-scope",
      title: "What do verification badges guarantee?",
      titleUr: "تصدیقی بیجز کی حدود کیا ہیں؟",
      body: "Verification badges describe the exact scope checked (e.g. contact verified, documents reviewed by staff, site inspected). They never replace independent legal due diligence with PLRA/BOR or the housing authority.",
      status: "PUBLISHED",
    },
  ];

  for (const c of contents) {
    await db.cmsContent.upsert({
      where: { slug: c.slug },
      create: { ...c, authorId: "SYSTEM_SEED" },
      update: {},
    });
  }
}

async function seedNotificationTemplates() {
  const templates = [
    {
      key: "OTP_EMAIL",
      channel: "EMAIL",
      subject: "ZAMEENZONE Verification Code",
      bodyEn: "Your ZAMEENZONE verification code is {{code}}. It expires in 15 minutes.",
      bodyUr: "آپ کا زمین زون تصدیقی کوڈ {{code}} ہے۔ یہ 15 منٹ میں ختم ہو جائے گا۔",
    },
    {
      key: "ADMIN_BOOTSTRAP_INVITE",
      channel: "EMAIL",
      subject: "ZAMEENZONE Super Admin Account Setup",
      bodyEn: "Use this one-time link to set your Super Admin password and enroll TOTP MFA: {{setupUrl}}",
      bodyUr: null,
    },
    {
      key: "STAFF_INVITATION",
      channel: "EMAIL",
      subject: "You have been invited to ZAMEENZONE Staff Portal",
      bodyEn: "You have been assigned the {{role}} role. Complete password setup and mandatory MFA enrollment here: {{setupUrl}}",
      bodyUr: null,
    },
    {
      key: "LISTING_APPROVED",
      channel: "IN_APP",
      subject: "Listing Approved & Published",
      bodyEn: "Your listing {{listingCode}} has been approved by moderation and is now searchable.",
      bodyUr: "آپ کا اشتہار {{listingCode}} منظور ہو کر شائع ہو چکا ہے۔",
    },
  ];

  for (const t of templates) {
    await db.notificationTemplate.upsert({
      where: { key: t.key },
      create: t,
      update: { subject: t.subject, bodyEn: t.bodyEn, bodyUr: t.bodyUr },
    });
  }
}

async function main() {
  console.log("Seeding ZAMEENZONE system & reference data only (zero demo users/listings)...");
  await seedGeography();
  await seedTaxonomy();
  await seedPackagesAndConfig();
  await seedLegalDraftsAndFaqs();
  await seedNotificationTemplates();
  console.log("Reference data seed complete.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Reference seed failed:", err);
    process.exit(1);
  });
