"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { Search, BookmarkPlus, GitCompare, Map, SlidersHorizontal } from "lucide-react";
import { ListingCard, ListingCardData } from "./ListingCard";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

export function SearchResultsView({ defaultPurpose }: { defaultPurpose: "SALE" | "RENT" }) {
  const locale = useLocale();
  const router = useRouter();
  const sp = useSearchParams();

  const [q, setQ] = useState(sp.get("q") ?? "");
  const [city, setCity] = useState(sp.get("city") ?? "");
  const [category, setCategory] = useState(sp.get("category") ?? "");
  const [subType, setSubType] = useState(sp.get("subType") ?? "");
  const [minPrice, setMinPrice] = useState(sp.get("minPrice") ?? "");
  const [maxPrice, setMaxPrice] = useState(sp.get("maxPrice") ?? "");
  const [bedrooms, setBedrooms] = useState(sp.get("bedrooms") ?? "");
  const [verifiedOnly, setVerifiedOnly] = useState(sp.get("verifiedOnly") === "true");
  const [sellerType, setSellerType] = useState(sp.get("sellerType") ?? "");
  const [sort, setSort] = useState(sp.get("sort") ?? "relevance");
  const [page, setPage] = useState(Number(sp.get("page") ?? 1));

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<ListingCardData[]>([]);
  const [total, setTotal] = useState(0);
  const [compareIds, setCompareIds] = useState<ListingCardData[]>([]);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const fetchResults = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      qs.set("purpose", defaultPurpose);
      if (q.trim()) qs.set("q", q.trim());
      if (city) qs.set("city", city);
      if (category) qs.set("category", category);
      if (subType) qs.set("subType", subType);
      if (minPrice) qs.set("minPrice", minPrice);
      if (maxPrice) qs.set("maxPrice", maxPrice);
      if (bedrooms) qs.set("bedrooms", bedrooms);
      if (verifiedOnly) qs.set("verifiedOnly", "true");
      if (sellerType) qs.set("sellerType", sellerType);
      if (sort) qs.set("sort", sort);
      qs.set("page", String(targetPage));
      qs.set("pageSize", "12");

      const res = await fetch(`/api/v1/search?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to load search results");
      }
      setItems(json.data.items);
      setTotal(json.data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setLoading(false);
    }
  }, [defaultPurpose, q, city, category, subType, minPrice, maxPrice, bedrooms, verifiedOnly, sellerType, sort]);

  useEffect(() => {
    fetchResults(page);
  }, [fetchResults, page]);

  function handleApply(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    fetchResults(1);
  }

  function handleCompareToggle(item: ListingCardData) {
    setCompareIds((prev) => {
      if (prev.some((x) => x.id === item.id)) {
        return prev.filter((x) => x.id !== item.id);
      }
      if (prev.length >= 3) return [...prev.slice(1), item];
      return [...prev, item];
    });
  }

  async function handleSaveSearch() {
    setSaveMsg(null);
    const res = await fetch("/api/v1/saved-searches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `${defaultPurpose} ${city || "Pakistan"} ${subType || ""}`.trim(),
        criteria: { purpose: defaultPurpose, city, subType, maxPrice },
      }),
    });
    if (res.ok) {
      setSaveMsg("Saved search alert enabled! Check Dashboard > Saved Searches.");
    } else {
      setSaveMsg("Sign in to save searches and receive match alerts.");
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / 12));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {defaultPurpose === "RENT" ? "Properties for Rent" : "Properties for Sale"}
          </h1>
          <p className="text-sm text-slate-600">
            {total} active listing{total === 1 ? "" : "s"} found (expired &amp; sold listings automatically excluded)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleSaveSearch}>
            <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
            Save Search
          </Button>
          <Link
            href={`/${locale}/plot-finder`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Map className="h-4 w-4" aria-hidden="true" />
            Map Search
          </Link>
        </div>
      </div>

      {saveMsg && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">
          {saveMsg}
        </div>
      )}

      {/* Compare tray */}
      {compareIds.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C4872C]/40 bg-[#F6F1E7] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <GitCompare className="h-4 w-4 text-[#0B4F3E]" aria-hidden="true" />
            <span className="font-semibold">Compare ({compareIds.length}/3):</span>
            {compareIds.map((c) => (
              <Badge key={c.id} variant="emerald">
                {c.listingId}
              </Badge>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() =>
                router.push(`/${locale}/compare?ids=${compareIds.map((c) => c.id).join(",")}`)
              }
            >
              Compare Now
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setCompareIds([])}>
              Clear
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-4">
        {/* Filter Sidebar */}
        <form
          onSubmit={handleApply}
          className="h-fit space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2 text-sm font-semibold text-slate-900">
            <SlidersHorizontal className="h-4 w-4 text-[#0B4F3E]" aria-hidden="true" />
            <span>Filters &amp; Smart Query</span>
          </div>

          <div>
            <label htmlFor="filter-q" className="mb-1 block text-xs font-medium text-slate-600">
              Keyword / Urdu / Roman Urdu
            </label>
            <Input
              id="filter-q"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="e.g. ghar Sahiwal, گھر، plot"
            />
          </div>

          <div>
            <label htmlFor="filter-city" className="mb-1 block text-xs font-medium text-slate-600">
              City
            </label>
            <Select id="filter-city" value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">All Pakistan</option>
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
            <label htmlFor="filter-cat" className="mb-1 block text-xs font-medium text-slate-600">
              Category
            </label>
            <Select id="filter-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All Categories</option>
              <option value="RESIDENTIAL">Residential</option>
              <option value="COMMERCIAL">Commercial</option>
              <option value="LAND">Land / Plots</option>
              <option value="INDUSTRIAL">Industrial</option>
              <option value="SPECIAL_PURPOSE">Special Purpose</option>
            </Select>
          </div>

          <div>
            <label htmlFor="filter-sub" className="mb-1 block text-xs font-medium text-slate-600">
              Property Type
            </label>
            <Select id="filter-sub" value={subType} onChange={(e) => setSubType(e.target.value)}>
              <option value="">Any Subtype</option>
              <option value="HOUSE">House</option>
              <option value="FLAT">Flat</option>
              <option value="RESIDENTIAL_PLOT">Residential Plot</option>
              <option value="COMMERCIAL_PLOT">Commercial Plot</option>
              <option value="SHOP">Shop</option>
              <option value="OFFICE">Office</option>
              <option value="WAREHOUSE">Warehouse</option>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="filter-minp" className="mb-1 block text-xs font-medium text-slate-600">
                Min PKR
              </label>
              <Input
                id="filter-minp"
                type="number"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="0"
              />
            </div>
            <div>
              <label htmlFor="filter-maxp" className="mb-1 block text-xs font-medium text-slate-600">
                Max PKR
              </label>
              <Input
                id="filter-maxp"
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="50000000"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="filter-beds" className="mb-1 block text-xs font-medium text-slate-600">
                Min Beds
              </label>
              <Select id="filter-beds" value={bedrooms} onChange={(e) => setBedrooms(e.target.value)}>
                <option value="">Any</option>
                <option value="2">2+</option>
                <option value="3">3+</option>
                <option value="4">4+</option>
                <option value="5">5+</option>
              </Select>
            </div>
            <div>
              <label htmlFor="filter-seller" className="mb-1 block text-xs font-medium text-slate-600">
                Poster
              </label>
              <Select id="filter-seller" value={sellerType} onChange={(e) => setSellerType(e.target.value)}>
                <option value="">All</option>
                <option value="OWNER">Owner Direct</option>
                <option value="AGENT">Agency / Agent</option>
              </Select>
            </div>
          </div>

          <div>
            <label htmlFor="filter-sort" className="mb-1 block text-xs font-medium text-slate-600">
              Sort By
            </label>
            <Select id="filter-sort" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="relevance">Relevance (Sponsored First)</option>
              <option value="newest">Newest First</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </Select>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
              className="rounded border-slate-300"
            />
            Verified Badges Only
          </label>

          <Button type="submit" className="w-full">
            <Search className="h-4 w-4" aria-hidden="true" />
            Apply Filters
          </Button>
        </form>

        {/* Results Grid */}
        <div className="lg:col-span-3">
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-72 animate-pulse rounded-xl bg-slate-200" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
              <p>{error}</p>
              <Button className="mt-3" size="sm" onClick={() => fetchResults(page)}>
                Retry
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
              <p className="text-base font-semibold text-slate-800">No properties match your filters</p>
              <p className="mt-1 text-sm text-slate-500">
                Try broadening your price ceiling or selecting All Cities.
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((item) => (
                  <ListingCard
                    key={item.id}
                    listing={item}
                    onCompareToggle={handleCompareToggle}
                    isCompared={compareIds.some((c) => c.id === item.id)}
                  />
                ))}
              </div>

              {/* Pagination */}
              <div className="mt-8 flex items-center justify-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span className="text-sm text-slate-600">
                  Page {page} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
