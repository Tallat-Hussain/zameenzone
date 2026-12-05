import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { toListingApiDto } from "@/modules/listings/service";
import { PrintButton } from "./PrintButton";

export const dynamic = "force-dynamic";

export default async function BrochurePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const listing = await db.listing.findFirst({
    where: { OR: [{ id }, { listingCode: id }], deletedAt: null },
    include: { property: true, media: { take: 1 }, organization: true, author: true },
  });
  if (!listing) notFound();

  const dto = toListingApiDto(listing);

  return (
    <div className="mx-auto max-w-3xl bg-white p-8 my-6 border border-slate-200 rounded-xl shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-200 pb-4 print:hidden">
        <span className="text-xs text-slate-500">Printable Property Brochure</span>
        <PrintButton />
      </div>

      <div className="mt-4 flex items-start justify-between">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-wider text-[#C4872C]">
            ZAMEENZONE PROPERTY BROCHURE
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">{dto.title}</h1>
          <p className="text-sm text-slate-600">
            {dto.location.locality}, {dto.location.city}, {dto.location.province}
          </p>
        </div>
        <div className="text-end">
          <p className="font-mono text-xs text-slate-500">{dto.listingId}</p>
          <p className="font-display text-xl font-bold text-[#0B4F3E]">{dto.priceFormatted}</p>
        </div>
      </div>

      {dto.media[0]?.url && (
        <img
          src={dto.media[0].url}
          alt={dto.title}
          className="mt-5 h-64 w-full rounded-lg object-cover border border-slate-200"
        />
      )}

      <div className="mt-6 grid grid-cols-3 gap-4 rounded-lg bg-slate-50 p-4 text-sm">
        <div><span className="text-slate-500 block text-xs">Area</span><strong>{dto.area.value} {dto.area.unit} ({dto.area.squareFeet} sq ft)</strong></div>
        <div><span className="text-slate-500 block text-xs">Bedrooms / Baths</span><strong>{dto.bedrooms} / {dto.bathrooms}</strong></div>
        <div><span className="text-slate-500 block text-xs">Purpose</span><strong>{dto.purpose}</strong></div>
      </div>

      <div className="mt-6">
        <h2 className="font-semibold text-slate-900">Property Overview</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-700">{dto.description}</p>
      </div>

      <div className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-600 flex justify-between">
        <span>Listed by: {listing.organization?.name ?? listing.author.fullName}</span>
        <span>Informational ad only — does not certify legal ownership.</span>
      </div>
    </div>
  );
}
