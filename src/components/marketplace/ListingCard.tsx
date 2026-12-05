"use client";

import Link from "next/link";
import { useLocale } from "next-intl";
import { BedDouble, Bath, Maximize2, MapPin, ShieldCheck, Heart, GitCompare } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";

export interface ListingCardData {
  id: string;
  listingId: string;
  title: string;
  propertyType: string;
  purpose: string;
  location: { city: string; locality: string; province: string };
  price: { amount: number; currency: string };
  priceFormatted: string;
  priceFormattedUr?: string;
  area: { value: number; unit: string; squareFeet: number };
  bedrooms: number;
  bathrooms: number;
  status: string;
  isSponsored: boolean;
  sponsoredTier?: string | null;
  media?: Array<{ url: string; caption?: string | null }>;
  verification: {
    identityVerified: boolean;
    documentsReviewed: boolean;
    authorityConfirmed: boolean;
  };
}

export function ListingCard({
  listing,
  onCompareToggle,
  isCompared,
}: {
  listing: ListingCardData;
  onCompareToggle?: (listing: ListingCardData) => void;
  isCompared?: boolean;
}) {
  const locale = useLocale();
  const [favorited, setFavorited] = useState(false);
  const [favLoading, setFavLoading] = useState(false);

  const imgSrc =
    listing.media?.[0]?.url ||
    "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 500'%3E%3Crect width='800' height='500' fill='%23E7F2EE'/%3E%3Ctext x='400' y='250' text-anchor='middle' font-family='sans-serif' font-size='24' fill='%230B4F3E'%3EZAMEENZONE%3C/text%3E%3C/svg%3E";

  async function handleFavorite(e: React.MouseEvent) {
    e.preventDefault();
    setFavLoading(true);
    try {
      const res = await fetch("/api/v1/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId: listing.id }),
      });
      if (res.ok) {
        const json = await res.json();
        setFavorited(Boolean(json.data?.favorited));
      }
    } finally {
      setFavLoading(false);
    }
  }

  const hasBadge =
    listing.verification.documentsReviewed ||
    listing.verification.identityVerified ||
    listing.verification.authorityConfirmed;

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-md">
      <Link href={`/${locale}/listings/${listing.id}`} className="relative block aspect-[16/10] bg-slate-100 overflow-hidden">
        <img
          src={imgSrc}
          alt={listing.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <div className="absolute top-2.5 start-2.5 flex flex-wrap gap-1.5">
          <Badge variant="emerald">{listing.purpose}</Badge>
          {listing.isSponsored && (
            <Badge variant="gold">
              {locale === "ur" ? "سپانسرڈ" : "Sponsored"}
            </Badge>
          )}
          {hasBadge && (
            <Badge variant="blue" title="Scoped verification only — not a legal title guarantee">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              {listing.verification.documentsReviewed ? "Docs Reviewed" : "Verified"}
            </Badge>
          )}
        </div>
        <span className="absolute bottom-2 end-2 rounded bg-slate-900/75 px-2 py-0.5 text-[10px] font-mono text-white">
          {listing.listingId}
        </span>
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="font-display text-lg font-bold text-[#0B4F3E]">
            {locale === "ur" && listing.priceFormattedUr ? listing.priceFormattedUr : listing.priceFormatted}
          </p>
          <div className="flex items-center gap-1">
            {onCompareToggle && (
              <button
                type="button"
                onClick={() => onCompareToggle(listing)}
                className={`rounded-md p-1.5 text-xs transition-colors cursor-pointer ${
                  isCompared ? "bg-[#0B4F3E] text-white" : "text-slate-500 hover:bg-slate-100"
                }`}
                aria-label={`Compare ${listing.title}`}
                title="Compare property"
              >
                <GitCompare className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={handleFavorite}
              disabled={favLoading}
              className={`rounded-md p-1.5 transition-colors cursor-pointer ${
                favorited ? "text-red-600 bg-red-50" : "text-slate-500 hover:bg-slate-100"
              }`}
              aria-label={`Save ${listing.title} to favorites`}
              title="Save favorite"
            >
              <Heart className={`h-4 w-4 ${favorited ? "fill-current" : ""}`} aria-hidden="true" />
            </button>
          </div>
        </div>

        <Link
          href={`/${locale}/listings/${listing.id}`}
          className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900 hover:text-[#0B4F3E]"
        >
          {listing.title}
        </Link>

        <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-600">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#C4872C]" aria-hidden="true" />
          <span className="truncate">
            {listing.location.locality}, {listing.location.city}
          </span>
        </p>

        <div className="mt-auto flex items-center gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1">
            <Maximize2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {listing.area.value} {listing.area.unit} ({listing.area.squareFeet} sq ft)
          </span>
          {listing.bedrooms > 0 && (
            <span className="inline-flex items-center gap-1">
              <BedDouble className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {listing.bedrooms}
            </span>
          )}
          {listing.bathrooms > 0 && (
            <span className="inline-flex items-center gap-1">
              <Bath className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {listing.bathrooms}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
