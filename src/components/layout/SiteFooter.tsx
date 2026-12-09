import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";

export function SiteFooter() {
  const locale = useLocale();
  const t = useTranslations("brand");
  const prefix = `/${locale}`;

  return (
    <footer className="mt-16 border-t border-slate-200 bg-slate-900 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12">
        <div className="grid gap-8 md:grid-cols-4">
          <div>
            <p className="font-display text-lg font-bold text-white">{t("name")}</p>
            <p className="mt-2 text-xs text-slate-400 leading-relaxed">{t("tagline")}</p>
            <p className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
              {t("disclaimer")}
            </p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white">Marketplace</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link href={`${prefix}/buy`} className="hover:text-white">Buy Property</Link></li>
              <li><Link href={`${prefix}/rent`} className="hover:text-white">Rent Property</Link></li>
              <li><Link href={`${prefix}/projects`} className="hover:text-white">New Projects</Link></li>
              <li><Link href={`${prefix}/wanted`} className="hover:text-white">Wanted Ads</Link></li>
              <li><Link href={`${prefix}/listings/new`} className="hover:text-white">Post a Listing</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white">GIS &amp; Tools</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link href={`${prefix}/plot-finder`} className="hover:text-white">Plot Finder</Link></li>
              <li><Link href={`${prefix}/societies`} className="hover:text-white">Housing Societies</Link></li>
              <li><Link href={`${prefix}/tools`} className="hover:text-white">Calculators &amp; Converter</Link></li>
              <li><Link href={`${prefix}/tools/valuation`} className="hover:text-white">AI Valuation (AVM)</Link></li>
              <li><Link href={`${prefix}/invest`} className="hover:text-white">Market Analytics</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white">Governance &amp; Legal</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link href={`${prefix}/about`} className="hover:text-white">About &amp; Contact</Link></li>
              <li><Link href={`${prefix}/support`} className="hover:text-white">Help &amp; Support Desk</Link></li>
              <li><Link href={`${prefix}/legal/terms`} className="hover:text-white">Terms (Draft)</Link></li>
              <li><Link href={`${prefix}/legal/privacy`} className="hover:text-white">Privacy Notice (Draft)</Link></li>
              <li><Link href={`${prefix}/legal/refunds`} className="hover:text-white">Refund &amp; Complaints (Draft)</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-6 text-xs text-slate-400">
          <span>&copy; 2026 ZAMEENZONE Pakistan. Verified Real Estate Marketplace &amp; Property Platform.</span>
          <span>WCAG 2.2 AA &bull; OpenAPI 3.1 &bull; English &amp; Urdu RTL</span>
        </div>
      </div>
    </footer>
  );
}
