import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Building2, MailCheck } from "lucide-react";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function SiteHeader({ user }: { user?: { fullName: string; roles: string[] } | null }) {
  const t = useTranslations("nav");
  const locale = useLocale();
  const prefix = `/${locale}`;
  const showDevOutbox =
    process.env.NODE_ENV === "development" && process.env.ENABLE_DEV_OUTBOX === "true";

  const navLinks = [
    { href: `${prefix}`, label: t("home") },
    { href: `${prefix}/buy`, label: t("buy") },
    { href: `${prefix}/rent`, label: t("rent") },
    { href: `${prefix}/projects`, label: t("projects") },
    { href: `${prefix}/plot-finder`, label: t("plotFinder") },
    { href: `${prefix}/agents`, label: t("agents") },
    { href: `${prefix}/societies`, label: t("societies") },
    { href: `${prefix}/invest`, label: t("invest") },
    { href: `${prefix}/tools`, label: t("tools") },
    { href: `${prefix}/news`, label: t("news") },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <div className="bg-[#0B4F3E] px-4 py-1.5 text-xs text-emerald-50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <span className="truncate">
            ZAMEENZONE Pakistan — Sahiwal Pilot &amp; Nationwide Marketplace
          </span>
          <div className="flex items-center gap-4 shrink-0">
            {showDevOutbox && (
              <Link href={`${prefix}/dev/outbox`} className="inline-flex items-center gap-1 hover:underline">
                <MailCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t("outbox")}</span>
              </Link>
            )}
            <Link href="/api/docs" className="hover:underline">
              API Docs
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
        <Link href={prefix} className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg bg-[#0B4F3E] text-white">
            <Building2 className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="font-display block text-base sm:text-lg font-bold tracking-tight text-[#0B4F3E] truncate">
              ZAMEENZONE
            </span>
            <span className="hidden sm:block text-[10px] font-medium uppercase tracking-wider text-[#C4872C]">
              Pakistan Property Portal
            </span>
          </div>
        </Link>

        <nav aria-label="Main navigation" className="hidden xl:flex items-center gap-1">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0B4F3E] transition-colors"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <LanguageSwitcher />
          {user ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Link
                href={`${prefix}/dashboard`}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                {t("dashboard")}
              </Link>
              <Link
                href={`${prefix}/portal`}
                className="rounded-lg bg-[#0B4F3E] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#083B2E]"
              >
                {t("portals")}
              </Link>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Link
                href={`${prefix}/login`}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                {t("login")}
              </Link>
              <Link
                href={`${prefix}/register`}
                className="rounded-lg bg-[#0B4F3E] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#083B2E]"
              >
                {t("register")}
              </Link>
            </div>
          )}
        </div>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="flex xl:hidden overflow-x-auto border-t border-slate-100 bg-slate-50 px-3 py-1.5 gap-1"
      >
        {navLinks.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="shrink-0 rounded-md px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white"
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
