import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldCheck, MapPin, BedDouble, Bath, Maximize2, Printer, Building2 } from "lucide-react";
import { db } from "@/lib/db";
import { toListingApiDto } from "@/modules/listings/service";
import { getSimilarListings } from "@/modules/search/service";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListingDetailActions } from "@/components/marketplace/ListingDetailActions";
import { ListingCard } from "@/components/marketplace/ListingCard";
import { MapSearchClient } from "@/components/gis/MapSearchClient";
import { Money } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;

  const listing = await db.listing.findFirst({
    where: { OR: [{ id }, { listingCode: id }], deletedAt: null },
    include: {
      property: true,
      media: { orderBy: { sortOrder: "asc" } },
      verifications: { where: { status: "APPROVED_BADGE" }, include: { badges: true } },
      priceHistory: { orderBy: { createdAt: "desc" }, take: 8 },
      organization: { select: { id: true, name: true, slug: true, verificationStatus: true } },
      author: { select: { id: true, fullName: true, verificationLevel: true } },
      society: { select: { id: true, name: true, slug: true } },
    },
  });

  if (!listing) notFound();

  const dto = toListingApiDto(listing);
  const similar = await getSimilarListings(listing.id, 3);
  const badges = listing.verifications.flatMap((v) => v.badges.filter((b) => b.active));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: dto.title,
    description: dto.description,
    url: `/${locale}/listings/${dto.id}`,
    offers: {
      "@type": "Offer",
      price: dto.price.amount,
      priceCurrency: "PKR",
    },
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <Link href={`/${locale}/buy`} className="hover:underline">Marketplace</Link>
          <span>/</span>
          <span>{dto.location.city}</span>
          <span>/</span>
          <span className="font-mono font-semibold text-slate-900">{dto.listingId}</span>
        </div>
        <Link
          href={`/${locale}/listings/${dto.id}/brochure`}
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Printable Brochure
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Media */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="aspect-[16/9] bg-slate-100">
              <img
                src={dto.media[0]?.url}
                alt={dto.title}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="p-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="emerald">{dto.purpose}</Badge>
                <Badge variant="slate">{dto.status}</Badge>
                {dto.isSponsored && <Badge variant="gold">Sponsored</Badge>}
                {badges.map((b) => (
                  <Badge key={b.id} variant="blue" title={b.scopeNote}>
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {b.badgeLevel.replace(/_/g, " ")}
                  </Badge>
                ))}
              </div>

              <h1 className="mt-3 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
                {dto.title}
              </h1>

              <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-600">
                <MapPin className="h-4 w-4 text-[#C4872C]" aria-hidden="true" />
                {dto.location.locality}, {dto.location.city}, {dto.location.province}
              </p>

              <div className="mt-4 flex flex-wrap items-baseline justify-between gap-4 border-y border-slate-100 py-4">
                <div>
                  <p className="font-display text-2xl font-extrabold text-[#0B4F3E]">
                    {dto.priceFormatted}
                  </p>
                  <p className="text-xs text-slate-500">
                    PKR {dto.price.amount.toLocaleString()} {dto.negotiable ? "• Negotiable" : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-5 text-sm text-slate-700">
                  <span className="inline-flex items-center gap-1.5">
                    <Maximize2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    {dto.area.value} {dto.area.unit} ({dto.area.squareFeet} sq ft)
                  </span>
                  {dto.bedrooms > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <BedDouble className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      {dto.bedrooms} Beds
                    </span>
                  )}
                  {dto.bathrooms > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <Bath className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      {dto.bathrooms} Baths
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-5">
                <h2 className="text-base font-semibold text-slate-900">Description</h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {dto.description}
                </p>
              </div>

              {dto.amenities.length > 0 && (
                <div className="mt-5">
                  <h2 className="text-base font-semibold text-slate-900">Amenities &amp; Features</h2>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {dto.amenities.map((am) => (
                      <Badge key={am} variant="slate">{am}</Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Scoped Verification Disclosure */}
          <Card>
            <CardHeader>
              <CardTitle>Verification Scope &amp; Legal Disclaimer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-slate-700">
              {badges.length === 0 ? (
                <p className="text-slate-600">
                  No verification badges currently granted on this listing. Always verify Fard, Registry, and NOC records independently.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {badges.map((b) => (
                    <li key={b.id} className="flex items-start gap-2">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
                      <span>
                        <strong>{b.badgeLevel.replace(/_/g, " ")}</strong>: {b.scopeNote}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                Verification badges and map pins reflect scoped platform checks only and never constitute legal ownership certification (BR-019).
              </p>
            </CardContent>
          </Card>

          {/* Map */}
          {dto.location.latitude && dto.location.longitude && (
            <MapSearchClient
              centerLat={dto.location.latitude}
              centerLng={dto.location.longitude}
              zoom={14}
              heightClass="h-[320px]"
              markers={[
                {
                  id: dto.id,
                  label: dto.title,
                  subLabel: dto.priceFormatted,
                  lat: dto.location.latitude,
                  lng: dto.location.longitude,
                },
              ]}
            />
          )}

          {/* Price History */}
          {listing.priceHistory.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Price History</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2 text-sm">
                  {listing.priceHistory.map((ph) => (
                    <div key={ph.id} className="flex items-center justify-between border-b border-slate-100 pb-1.5 last:border-0">
                      <span className="text-slate-600">{ph.createdAt.toDateString()}</span>
                      <span className="font-semibold text-slate-900">
                        {Money.fromPaisa(ph.pricePaisa).formatPakistani("en")}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-5">
          <Card>
            <CardHeader><CardTitle>Accountable Poster</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Building2 className="h-4 w-4 text-[#0B4F3E]" aria-hidden="true" />
                <span>{listing.organization?.name ?? listing.author.fullName}</span>
              </div>
              <p className="text-xs text-slate-600">
                Declared Relationship: <strong>{dto.relationshipToProp.replace(/_/g, " ")}</strong>
              </p>
              <p className="text-xs text-slate-600">
                Condition: {dto.condition.replace(/_/g, " ")} &bull; Ownership: {dto.ownershipType}
              </p>
              {listing.society && (
                <p className="text-xs text-slate-600">
                  Society:{" "}
                  <Link href={`/${locale}/societies`} className="font-medium text-[#0B4F3E] hover:underline">
                    {listing.society.name}
                  </Link>
                </p>
              )}
            </CardContent>
          </Card>

          <ListingDetailActions
            listingId={dto.id}
            listingCode={dto.listingId}
            defaultOfferRupees={dto.price.amount}
          />
        </div>
      </div>

      {similar.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-xl font-bold text-slate-900">Similar Properties Nearby</h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {similar.map((s) => (
              <ListingCard key={s.id} listing={s} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
