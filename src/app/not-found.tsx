import Link from "next/link";

export default function RootNotFoundPage() {
  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center bg-[#F8FAF9] px-4 text-slate-900 antialiased">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#C4872C]">404</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Page not found</h1>
          <p className="mt-2 text-sm text-slate-600">
            The requested page could not be found or is unavailable on this deployment surface.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/en"
              className="rounded-lg bg-[#0B4F3E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#083B2E]"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
