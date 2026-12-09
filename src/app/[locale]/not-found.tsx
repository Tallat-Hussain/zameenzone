import Link from "next/link";
import { Building2, Search } from "lucide-react";

export default function LocaleNotFoundPage() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center px-4 py-20 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0B4F3E]/10 text-[#0B4F3E]">
        <Building2 className="h-6 w-6" aria-hidden="true" />
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-[#C4872C]">404</p>
      <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">Page not found</h1>
      <p className="mt-2 text-sm text-slate-600">
        The property listing or page you requested could not be found or is unavailable on this surface.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/en"
          className="inline-flex h-10 items-center rounded-lg bg-[#0B4F3E] px-4 text-sm font-semibold text-white hover:bg-[#083B2E]"
        >
          Back to Home
        </Link>
        <Link
          href="/en/buy"
          className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          Browse Properties
        </Link>
      </div>
    </div>
  );
}
