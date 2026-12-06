import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  Home,
  KeyRound,
  Building,
  MapPinned,
  Calculator,
  ShieldCheck,
  TrendingUp,
  PlusCircle,
} from "lucide-react";
import { db } from "@/lib/db";
import { toListingApiDto } from "@/modules/listings/service";
import { HeroSearchBar } from "@/components/marketplace/HeroSearchBar";
import { ListingCard } from "@/components/marketplace/ListingCard";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations("home");
  const prefix = `/${locale}`;
  const now = new Date();

  const [featuredRows, sahiwalCount, totalPublished, projectsCount, societiesCount] = await Promise.all([
    db.listing.findMany({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      include: {
        property: true,
        media: { take: 1 },
        verifications: { where: { status: "APPROVED_BADGE" }, select: { targetLevel: true, status: true } },
      },
      orderBy: [{ isSponsored: "desc" }, { publishedAt: "desc" }],
      take: 6,
    }),
    db.listing.count({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        property: { city: "Sahiwal" },
      },
    }),
    db.listing.count({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    }),
    db.developerProject.count({ where: { status: "ACTIVE" } }),
    db.society.count(),
  ]);

  const featuredListings = featuredRows.map(toListingApiDto);

  const serviceTiles = [
    { href: `${prefix}/buy`, title: "Buy Property", desc: "Houses, flats & plots across Pakistan", icon: Home },
    { href: `${prefix}/rent`, title: "Rent & Lease", desc: "Verified residential & commercial rentals", icon: KeyRound },
    { href: `${prefix}/projects`, title: "New Projects", desc: `${projectsCount} active developer projects`, icon: Building },
    { href: `${prefix}/plot-finder`, title: "GIS Plot Finder", desc: `${societiesCount} mapped housing societies`, icon: MapPinned },
    { href: `${prefix}/tools`, title: "Calculators", desc: "Marla converter, mortgage & taxes", icon: Calculator },
    { href: `${prefix}/tools/valuation`, title: "AI Valuation", desc: "Comparable-based asking estimate", icon: ShieldCheck },
    { href: `${prefix}/invest`, title: "Market Index", desc: "City price indices & AI AVM", icon: TrendingUp },
    { href: `${prefix}/listings/new`, title: "Post Listing", desc: "List property with draft & review", icon: PlusCircle },
  ];

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0B4F3E] via-[#0E5D49] to-[#08352A] px-4 py-14 text-white">
        <div className="mx-auto max-w-6xl text-center">
          <div className="mb-4 flex justify-center gap-2">
            <Badge variant="gold">Sahiwal Pilot Live</Badge>
            <Badge variant="emerald" className="bg-white/15 text-white border-white/25">
              {totalPublished} Active Listings
            </Badge>
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-5xl">
            {t("heroTitle")}
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-emerald-100 sm:text-base">
            {t("heroSubtitle")}
          </p>

          <HeroSearchBar />
        </div>
      </section>

      {/* Service Tiles */}
      <section className="mx-auto max-w-7xl px-4 py-10">
        <h2 className="font-display text-xl font-bold text-slate-900">{t("servicesTitle")}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {serviceTiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <Link
                key={tile.href}
                href={tile.href}
                className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition-all hover:border-[#0B4F3E] hover:shadow-sm"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F6F1E7] text-[#0B4F3E]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{tile.title}</h3>
                  <p className="mt-0.5 text-xs text-slate-600">{tile.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Sahiwal Pilot Spotlight */}
      <section className="mx-auto max-w-7xl px-4 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-[#F6F1E7] px-6 py-5">
          <div>
            <Badge variant="gold">PILOT CITY</Badge>
            <h2 className="mt-2 font-display text-xl font-bold text-slate-900">
              {t("sahiwalSpotlight")} — {sahiwalCount} Active Listings
            </h2>
            <p className="mt-1 text-sm text-slate-700">
              Explore residential, commercial, and mapped society plots in Sahiwal with Plot Finder boundaries.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`${prefix}/buy?city=Sahiwal`}
              className="rounded-lg bg-[#0B4F3E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#083B2E]"
            >
              Browse Sahiwal
            </Link>
            <Link
              href={`${prefix}/plot-finder`}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Open Plot Finder
            </Link>
          </div>
        </div>
      </section>

      {/* Featured Listings */}
      <section className="mx-auto max-w-7xl px-4 py-8">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-slate-900">{t("featuredTitle")}</h2>
          <Link href={`${prefix}/buy`} className="text-sm font-semibold text-[#0B4F3E] hover:underline">
            {t("viewAll")}
          </Link>
        </div>
        {featuredListings.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="text-sm font-semibold text-slate-800">No published listings yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Properties submitted and approved through moderation will appear here.
            </p>
            <Link
              href={`${prefix}/listings/new`}
              className="mt-4 inline-block rounded-lg bg-[#0B4F3E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#083B2E]"
            >
              Post a Listing
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featuredListings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
