import Link from "next/link";
import { db } from "@/lib/db";
import { toListingApiDto } from "@/modules/listings/service";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function ComparePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ids?: string }>;
}) {
  const { locale } = await params;
  const { ids } = await searchParams;
  const idList = (ids ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);

  const rows =
    idList.length > 0
      ? await db.listing.findMany({
          where: { id: { in: idList }, status: "PUBLISHED", deletedAt: null },
          include: {
            property: true,
            media: { take: 1 },
            verifications: { where: { status: "APPROVED_BADGE" } },
          },
        })
      : [];

  const items = rows.map(toListingApiDto);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Property Comparison</h1>
          <p className="text-sm text-slate-600">Side-by-side price, area, price/sq.ft, and verification scope comparison.</p>
        </div>
        <Link href={`/${locale}/buy`} className="text-sm font-semibold text-[#0B4F3E] hover:underline">
          Back to Search
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          <p className="font-semibold text-slate-800">No properties selected for comparison</p>
          <p className="mt-1 text-xs text-slate-500">
            Select up to 3 listings from Buy or Rent search to compare them side by side.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-4 font-semibold text-slate-600">Attribute</th>
                {items.map((item) => (
                  <th key={item.id} className="p-4 font-semibold text-slate-900">
                    <Link href={`/${locale}/listings/${item.id}`} className="hover:text-[#0B4F3E]">
                      {item.title}
                    </Link>
                    <div className="mt-1">
                      <Badge variant="slate">{item.listingId}</Badge>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="p-4 font-medium text-slate-600">Price</td>
                {items.map((i) => (
                  <td key={i.id} className="p-4 font-bold text-[#0B4F3E]">{i.priceFormatted}</td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-600">City / Locality</td>
                {items.map((i) => (
                  <td key={i.id} className="p-4">{i.location.locality}, {i.location.city}</td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-600">Area</td>
                {items.map((i) => (
                  <td key={i.id} className="p-4">{i.area.value} {i.area.unit} ({i.area.squareFeet} sq ft)</td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-600">Price / Sq Ft</td>
                {items.map((i) => (
                  <td key={i.id} className="p-4">
                    PKR {Math.round(i.price.amount / Math.max(1, i.area.squareFeet)).toLocaleString()}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-600">Bedrooms / Bathrooms</td>
                {items.map((i) => (
                  <td key={i.id} className="p-4">{i.bedrooms} Beds / {i.bathrooms} Baths</td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-600">Verification Scope</td>
                {items.map((i) => (
                  <td key={i.id} className="p-4">
                    {i.verification.documentsReviewed ? "Documents Reviewed" : "Standard Ad"}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
