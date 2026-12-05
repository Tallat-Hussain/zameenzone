"use client";

import { useLocale } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { Globe } from "lucide-react";

export function LanguageSwitcher() {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  function switchLocale(nextLocale: "en" | "ur") {
    if (nextLocale === locale) return;
    const segments = pathname.split("/");
    if (segments[1] === "en" || segments[1] === "ur") {
      segments[1] = nextLocale;
      router.push(segments.join("/") || `/${nextLocale}`);
    } else {
      router.push(`/${nextLocale}${pathname}`);
    }
  }

  return (
    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
      <Globe className="ms-1.5 me-1 h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
      <button
        type="button"
        onClick={() => switchLocale("en")}
        className={`rounded-md px-2 py-1 font-medium transition-colors cursor-pointer ${
          locale === "en" ? "bg-[#0B4F3E] text-white" : "text-slate-700 hover:text-slate-900"
        }`}
        aria-label="Switch to English"
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => switchLocale("ur")}
        className={`rounded-md px-2 py-1 font-medium transition-colors cursor-pointer ${
          locale === "ur" ? "bg-[#0B4F3E] text-white" : "text-slate-700 hover:text-slate-900"
        }`}
        aria-label="اردو میں تبدیل کریں"
      >
        اردو
      </button>
    </div>
  );
}
