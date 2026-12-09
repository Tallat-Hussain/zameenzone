"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useLocale } from "next-intl";
import { Search, BookmarkPlus, GitCompare, Map, SlidersHorizontal, RotateCcw } from "lucide-react";
import { ListingCard, ListingCardData } from "./ListingCard";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

const AMENITY_OPTIONS = [
  "Parking",
  "Security",
  "Solar",
  "Corner",
  "Electricity",
  "Gas",
  "Water",
  "Mosque",
  "Park",
];

export function SearchResultsView({ defaultPurpose }: { defaultPurpose: "SALE" | "RENT" }) {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const spKey = sp.toString();

  // Draft form states hydrated from URL query parameters
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [city, setCity] = useState(sp.get("city") ?? "");
  const [locality, setLocality] = useState(sp.get("locality") ?? "");
  const [phase, setPhase] = useState(sp.get("phase") ?? "");
  const [block, setBlock] = useState(sp.get("block") ?? "");
  const [category, setCategory] = useState(sp.get("category") ?? "");
  const [subType, setSubType] = useState(sp.get("subType") ?? "");
  const [minPrice, setMinPrice] = useState(sp.get("minPrice") ?? "");
  const [maxPrice, setMaxPrice] = useState(sp.get("maxPrice") ?? "");
  const [areaUnit, setAreaUnit] = useState(sp.get("areaUnit") ?? "MARLA");
  const [minArea, setMinArea] = useState(sp.get("minArea") ?? "");
  const [maxArea, setMaxArea] = useState(sp.get("maxArea") ?? "");
  const [bedrooms, setBedrooms] = useState(sp.get("bedrooms") ?? "");
  const [bathrooms, setBathrooms] = useState(sp.get("bathrooms") ?? "");
  const [furnished, setFurnished] = useState(sp.get("furnished") ?? "");
  const [condition, setCondition] = useState(sp.get("condition") ?? "");
  const [postedWithinDays, setPostedWithinDays] = useState(sp.get("postedWithinDays") ?? "");
  const [verifiedOnly, setVerifiedOnly] = useState(sp.get("verifiedOnly") === "true");
  const [sellerType, setSellerType] = useState(sp.get("sellerType") ?? "");
  const [amenities, setAmenities] = useState<string[]>(() =>
    (sp.get("amenities") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
  const [amenitiesMode, setAmenitiesMode] = useState<"AND" | "OR">(
    sp.get("amenitiesMode") === "OR" ? "OR" : "AND",
  );
  const [sort, setSort] = useState(sp.get("sort") ?? "relevance");

  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<ListingCardData[]>([]);
  const [total, setTotal] = useState(0);
  const [compareIds, setCompareIds] = useState<ListingCardData[]>([]);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  // Sync draft form controls whenever URL params change (back/forward navigation or hero search)
  useEffect(() => {
    const cur = new URLSearchParams(spKey);
    setQ(cur.get("q") ?? "");
    setCity(cur.get("city") ?? "");
    setLocality(cur.get("locality") ?? "");
    setPhase(cur.get("phase") ?? "");
    setBlock(cur.get("block") ?? "");
    setCategory(cur.get("category") ?? "");
    setSubType(cur.get("subType") ?? "");
    setMinPrice(cur.get("minPrice") ?? "");
    setMaxPrice(cur.get("maxPrice") ?? "");
    setAreaUnit(cur.get("areaUnit") ?? "MARLA");
    setMinArea(cur.get("minArea") ?? "");
    setMaxArea(cur.get("maxArea") ?? "");
    setBedrooms(cur.get("bedrooms") ?? "");
    setBathrooms(cur.get("bathrooms") ?? "");
    setFurnished(cur.get("furnished") ?? "");
    setCondition(cur.get("condition") ?? "");
    setPostedWithinDays(cur.get("postedWithinDays") ?? "");
    setVerifiedOnly(cur.get("verifiedOnly") === "true");
    setSellerType(cur.get("sellerType") ?? "");
    setAmenities(
      (cur.get("amenities") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    );
    setAmenitiesMode(cur.get("amenitiesMode") === "OR" ? "OR" : "AND");
    setSort(cur.get("sort") ?? "relevance");
  }, [spKey]);

  const fetchFromParams = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const apiParams = new URLSearchParams(spKey);
      if (!apiParams.get("purpose")) {
        apiParams.set("purpose", defaultPurpose);
      }
      if (!apiParams.get("page")) apiParams.set("page", "1");
      apiParams.set("pageSize", "12");

      const res = await fetch(`/api/v1/search?${apiParams.toString()}`);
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
  }, [defaultPurpose, spKey]);

  useEffect(() => {
    fetchFromParams();
  }, [fetchFromParams]);

  function buildUrlParams(targetPage: number, overrideSort?: string): URLSearchParams {
    const cur = new URLSearchParams(spKey);
    const qs = new URLSearchParams();

    // Preserve geo/society URL constraints if present
    for (const geoKey of ["societyId", "minLat", "maxLat", "minLng", "maxLng", "lat", "lng", "radiusKm"]) {
      const val = cur.get(geoKey);
      if (val) qs.set(geoKey, val);
    }

    if (q.trim()) qs.set("q", q.trim());
    if (city) qs.set("city", city);
    if (locality.trim()) qs.set("locality", locality.trim());
    if (phase.trim()) qs.set("phase", phase.trim());
    if (block.trim()) qs.set("block", block.trim());
    if (category) qs.set("category", category);
    if (subType) qs.set("subType", subType);
    if (minPrice.trim()) qs.set("minPrice", minPrice.trim());
    if (maxPrice.trim()) qs.set("maxPrice", maxPrice.trim());
    if (minArea.trim() || maxArea.trim()) {
      qs.set("areaUnit", areaUnit);
      if (minArea.trim()) qs.set("minArea", minArea.trim());
      if (maxArea.trim()) qs.set("maxArea", maxArea.trim());
    }
    if (bedrooms) qs.set("bedrooms", bedrooms);
    if (bathrooms) qs.set("bathrooms", bathrooms);
    if (furnished) qs.set("furnished", furnished);
    if (condition) qs.set("condition", condition);
    if (postedWithinDays) qs.set("postedWithinDays", postedWithinDays);
    if (verifiedOnly) qs.set("verifiedOnly", "true");
    if (sellerType) qs.set("sellerType", sellerType);
    if (amenities.length > 0) {
      qs.set("amenities", amenities.join(","));
      if (amenitiesMode === "OR") qs.set("amenitiesMode", "OR");
    }
    const effectiveSort = overrideSort ?? sort;
    if (effectiveSort && effectiveSort !== "relevance") qs.set("sort", effectiveSort);
    if (targetPage > 1) qs.set("page", String(targetPage));
    return qs;
  }

  function pushUrl(qs: URLSearchParams) {
    const serialized = qs.toString();
    router.replace(serialized ? `${pathname}?${serialized}` : pathname, { scroll: false });
  }

  function handleApply(e: React.FormEvent) {
    e.preventDefault();
    pushUrl(buildUrlParams(1));
  }

  function handleSortChange(nextSort: string) {
    setSort(nextSort);
    pushUrl(buildUrlParams(1, nextSort));
  }

  function handlePageChange(nextPage: number) {
    const qs = new URLSearchParams(spKey);
    if (nextPage > 1) qs.set("page", String(nextPage));
    else qs.delete("page");
    pushUrl(qs);
  }

  function handleResetFilters() {
    router.replace(pathname, { scroll: false });
  }

  function toggleAmenity(am: string) {
    setAmenities((prev) => (prev.includes(am) ? prev.filter((x) => x !== am) : [...prev, am]));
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
        criteria: {
          purpose: defaultPurpose,
          q: q || undefined,
          city: city || undefined,
          locality: locality || undefined,
          category: category || undefined,
          subType: subType || undefined,
          minPrice: minPrice || undefined,
          maxPrice: maxPrice || undefined,
          bedrooms: bedrooms || undefined,
          bathrooms: bathrooms || undefined,
          verifiedOnly,
        },
      }),
    });
    if (res.ok) {
      setSaveMsg("Saved search alert enabled! Check Dashboard > Saved Searches.");
    } else {
      setSaveMsg("Sign in to save searches and receive match alerts.");
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / 12));
  const hasGeoFilter =
    Boolean(sp.get("minLat") && sp.get("maxLat")) || Boolean(sp.get("lat") && sp.get("radiusKm")) || Boolean(sp.get("societyId"));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {defaultPurpose === "RENT" ? "Properties for Rent" : "Properties for Sale"}
          </h1>
          <p className="text-sm text-slate-600" data-testid="search-total-count">
            {total} active listing{total === 1 ? "" : "s"} found (expired, sold &amp; withdrawn listings excluded)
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

      {hasGeoFilter && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-700">
          <span>Geographic / society boundary filter active</span>
          <button
            type="button"
            className="font-medium text-[#0B4F3E] underline cursor-pointer"
            onClick={handleResetFilters}
          >
            Clear all filters
          </button>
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
          <div className="flex items-center justify-between border-b border-slate-100 pb-2 text-sm font-semibold text-slate-900">
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#0B4F3E]" aria-hidden="true" />
              <span>Filters &amp; Smart Query</span>
            </span>
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 text-xs font-normal text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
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
              <option value="Gujranwala">Gujranwala</option>
              <option value="Sialkot">Sialkot</option>
              <option value="Bahawalpur">Bahawalpur</option>
              <option value="Karachi">Karachi</option>
              <option value="Hyderabad">Hyderabad</option>
              <option value="Sukkur">Sukkur</option>
              <option value="Peshawar">Peshawar</option>
              <option value="Abbottabad">Abbottabad</option>
              <option value="Quetta">Quetta</option>
              <option value="Gwadar">Gwadar</option>
              <option value="Gilgit">Gilgit</option>
              <option value="Muzaffarabad">Muzaffarabad</option>
            </Select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-3">
              <label htmlFor="filter-locality" className="mb-1 block text-xs font-medium text-slate-600">
                Area / Society / Locality
              </label>
              <Input
                id="filter-locality"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                placeholder="e.g. Farid Town, DHA"
              />
            </div>
            <div>
              <label htmlFor="filter-phase" className="mb-1 block text-xs font-medium text-slate-600">
                Phase
              </label>
              <Input
                id="filter-phase"
                value={phase}
                onChange={(e) => setPhase(e.target.value)}
                placeholder="Phase"
              />
            </div>
            <div className="col-span-2">
              <label htmlFor="filter-block" className="mb-1 block text-xs font-medium text-slate-600">
                Block / Sector
              </label>
              <Input
                id="filter-block"
                value={block}
                onChange={(e) => setBlock(e.target.value)}
                placeholder="e.g. Block B"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="filter-cat" className="mb-1 block text-xs font-medium text-slate-600">
                Category
              </label>
              <Select id="filter-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">All</option>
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
                <option value="FLAT">Flat / Apartment</option>
                <option value="PORTION">Portion</option>
                <option value="RESIDENTIAL_PLOT">Residential Plot</option>
                <option value="COMMERCIAL_PLOT">Commercial Plot</option>
                <option value="SHOP">Shop</option>
                <option value="OFFICE">Office</option>
                <option value="WAREHOUSE">Warehouse</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="filter-minp" className="mb-1 block text-xs font-medium text-slate-600">
                Min Price (PKR/Lakh/Cr)
              </label>
              <Input
                id="filter-minp"
                type="text"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="e.g. 50 Lakh"
              />
            </div>
            <div>
              <label htmlFor="filter-maxp" className="mb-1 block text-xs font-medium text-slate-600">
                Max Price (PKR/Lakh/Cr)
              </label>
              <Input
                id="filter-maxp"
                type="text"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="e.g. 2.5 Crore"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600">Area Range</span>
              <select
                aria-label="Area Unit"
                value={areaUnit}
                onChange={(e) => setAreaUnit(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs"
              >
                <option value="MARLA">Marla</option>
                <option value="KANAL">Kanal</option>
                <option value="SQFT">Sq Ft</option>
                <option value="SQYD">Sq Yd</option>
                <option value="ACRE">Acre</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input
                id="filter-mina"
                type="number"
                min={0}
                step="0.5"
                value={minArea}
                onChange={(e) => setMinArea(e.target.value)}
                placeholder={`Min ${areaUnit}`}
                aria-label="Minimum area"
              />
              <Input
                id="filter-maxa"
                type="number"
                min={0}
                step="0.5"
                value={maxArea}
                onChange={(e) => setMaxArea(e.target.value)}
                placeholder={`Max ${areaUnit}`}
                aria-label="Maximum area"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="filter-beds" className="mb-1 block text-xs font-medium text-slate-600">
                Bedrooms
              </label>
              <Select id="filter-beds" value={bedrooms} onChange={(e) => setBedrooms(e.target.value)}>
                <option value="">Any</option>
                <option value="1">1+</option>
                <option value="2">2+</option>
                <option value="3">3+</option>
                <option value="4">4+</option>
                <option value="5">5+</option>
              </Select>
            </div>
            <div>
              <label htmlFor="filter-baths" className="mb-1 block text-xs font-medium text-slate-600">
                Bathrooms
              </label>
              <Select id="filter-baths" value={bathrooms} onChange={(e) => setBathrooms(e.target.value)}>
                <option value="">Any</option>
                <option value="1">1+</option>
                <option value="2">2+</option>
                <option value="3">3+</option>
                <option value="4">4+</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="filter-furnished" className="mb-1 block text-xs font-medium text-slate-600">
                Furnishing
              </label>
              <Select id="filter-furnished" value={furnished} onChange={(e) => setFurnished(e.target.value)}>
                <option value="">Any</option>
                <option value="true">Furnished</option>
                <option value="false">Unfurnished</option>
              </Select>
            </div>
            <div>
              <label htmlFor="filter-posted" className="mb-1 block text-xs font-medium text-slate-600">
                Posted Within
              </label>
              <Select
                id="filter-posted"
                value={postedWithinDays}
                onChange={(e) => setPostedWithinDays(e.target.value)}
              >
                <option value="">Any time</option>
                <option value="1">Last 24 hours</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="filter-condition" className="mb-1 block text-xs font-medium text-slate-600">
                Condition
              </label>
              <Select id="filter-condition" value={condition} onChange={(e) => setCondition(e.target.value)}>
                <option value="">Any</option>
                <option value="BRAND_NEW">Brand New</option>
                <option value="EXCELLENT">Excellent</option>
                <option value="GOOD">Good</option>
                <option value="RENOVATION_NEEDED">Renovation Needed</option>
                <option value="UNDER_CONSTRUCTION">Under Construction</option>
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
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600">Amenities</span>
              <select
                aria-label="Amenities Match Mode"
                value={amenitiesMode}
                onChange={(e) => setAmenitiesMode(e.target.value as "AND" | "OR")}
                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px]"
              >
                <option value="AND">Match ALL</option>
                <option value="OR">Match ANY</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {AMENITY_OPTIONS.map((am) => {
                const active = amenities.includes(am);
                return (
                  <button
                    key={am}
                    type="button"
                    onClick={() => toggleAmenity(am)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-[#0B4F3E] bg-[#0B4F3E] text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300"
                    }`}
                  >
                    {am}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="filter-sort" className="mb-1 block text-xs font-medium text-slate-600">
              Sort By
            </label>
            <Select id="filter-sort" value={sort} onChange={(e) => handleSortChange(e.target.value)}>
              <option value="relevance">Relevance (Sponsored First)</option>
              <option value="newest">Newest First</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="area_asc">Area: Smallest First</option>
              <option value="area_desc">Area: Largest First</option>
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
              <Button className="mt-3" size="sm" onClick={fetchFromParams}>
                Retry
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
              <p className="text-base font-semibold text-slate-800">No properties match your filters</p>
              <p className="mt-1 text-sm text-slate-500">
                Try broadening your price ceiling or selecting All Pakistan.
              </p>
              <Button className="mt-4" size="sm" variant="outline" onClick={handleResetFilters}>
                Reset All Filters
              </Button>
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
                  onClick={() => handlePageChange(Math.max(1, page - 1))}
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
                  onClick={() => handlePageChange(page + 1)}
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
