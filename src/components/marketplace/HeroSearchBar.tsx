"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

export function HeroSearchBar() {
  const t = useTranslations("home");
  const locale = useLocale();
  const router = useRouter();

  const [tab, setTab] = useState<"BUY" | "RENT" | "PROJECTS">("BUY");
  const [city, setCity] = useState("");
  const [subType, setSubType] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [nlQuery, setNlQuery] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (tab === "PROJECTS") {
      router.push(`/${locale}/projects${city ? `?city=${encodeURIComponent(city)}` : ""}`);
      return;
    }

    const params = new URLSearchParams();
    if (nlQuery.trim()) params.set("q", nlQuery.trim());
    if (city) params.set("city", city);
    if (subType) params.set("subType", subType);
    if (maxPrice) params.set("maxPrice", maxPrice);

    const route = tab === "RENT" ? "rent" : "buy";
    const qs = params.toString();
    router.push(`/${locale}/${route}${qs ? `?${qs}` : ""}`);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto mt-8 max-w-4xl rounded-2xl border border-white/20 bg-white p-4 shadow-xl text-slate-900"
    >
      <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Search purpose">
        {(
          [
            { id: "BUY", label: t("tabBuy") },
            { id: "RENT", label: t("tabRent") },
            { id: "PROJECTS", label: t("tabProjects") },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
              tab === item.id
                ? "bg-[#0B4F3E] text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        <div>
          <label htmlFor="hero-city" className="mb-1 block text-xs font-medium text-slate-600">
            {t("cityLabel")}
          </label>
          <Select id="hero-city" value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">All Cities</option>
            <option value="Sahiwal">Sahiwal (Pilot)</option>
            <option value="Lahore">Lahore</option>
            <option value="Islamabad">Islamabad</option>
            <option value="Rawalpindi">Rawalpindi</option>
            <option value="Multan">Multan</option>
            <option value="Faisalabad">Faisalabad</option>
            <option value="Karachi">Karachi</option>
          </Select>
        </div>

        <div>
          <label htmlFor="hero-type" className="mb-1 block text-xs font-medium text-slate-600">
            {t("typeLabel")}
          </label>
          <Select id="hero-type" value={subType} onChange={(e) => setSubType(e.target.value)}>
            <option value="">Any Property Type</option>
            <option value="HOUSE">House</option>
            <option value="FLAT">Flat / Apartment</option>
            <option value="RESIDENTIAL_PLOT">Residential Plot</option>
            <option value="COMMERCIAL_PLOT">Commercial Plot</option>
            <option value="SHOP">Shop</option>
            <option value="OFFICE">Office</option>
            <option value="WAREHOUSE">Warehouse</option>
          </Select>
        </div>

        <div>
          <label htmlFor="hero-max-price" className="mb-1 block text-xs font-medium text-slate-600">
            {t("maxPriceLabel")}
          </label>
          <Select id="hero-max-price" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)}>
            <option value="">Any Budget</option>
            <option value="5000000">PKR 50 Lakh</option>
            <option value="15000000">PKR 1.5 Crore</option>
            <option value="25000000">PKR 2.5 Crore</option>
            <option value="50000000">PKR 5 Crore</option>
            <option value="100000000">PKR 10 Crore</option>
          </Select>
        </div>

        <div className="flex items-end">
          <Button type="submit" className="w-full" size="md">
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>{t("searchButton")}</span>
          </Button>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
        <Sparkles className="h-4 w-4 shrink-0 text-[#C4872C]" aria-hidden="true" />
        <Input
          aria-label="Natural language or Urdu search"
          value={nlQuery}
          onChange={(e) => setNlQuery(e.target.value)}
          placeholder={t("nlPlaceholder")}
          className="h-9 border-slate-200 bg-slate-50 text-xs"
        />
      </div>
    </form>
  );
}
