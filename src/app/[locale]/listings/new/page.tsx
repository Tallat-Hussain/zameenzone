"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { Sparkles, Upload } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { convertAreaAll } from "@/lib/units";

interface SocietyOption {
  id: string;
  name: string;
  city: string;
}

function ListingFormInner() {
  const locale = useLocale();
  const router = useRouter();
  const sp = useSearchParams();
  const editId = sp.get("editId");

  const [category, setCategory] = useState("RESIDENTIAL");
  const [subType, setSubType] = useState("HOUSE");
  const [purpose, setPurpose] = useState("SALE");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priceRupees, setPriceRupees] = useState("25000000");
  const [areaValue, setAreaValue] = useState("10");
  const [areaUnit, setAreaUnit] = useState<"MARLA" | "KANAL" | "SQFT" | "SQYD" | "SQM" | "ACRE" | "HECTARE">("MARLA");
  const [marlaStandardSqFt, setMarlaStandardSqFt] = useState(225);
  const [province, setProvince] = useState("Punjab");
  const [district, setDistrict] = useState("Sahiwal");
  const [city, setCity] = useState("Sahiwal");
  const [locality, setLocality] = useState("Farid Town");
  const [societyId, setSocietyId] = useState("");
  const [phaseName, setPhaseName] = useState("");
  const [blockName, setBlockName] = useState("");
  const [bedrooms, setBedrooms] = useState("4");
  const [bathrooms, setBathrooms] = useState("4");
  const [furnished, setFurnished] = useState(false);
  const [amenitiesText, setAmenitiesText] = useState("Parking, 24/7 Security, Park Facing");
  const [relationshipToProp, setRelationshipToProp] = useState("OWNER");
  const [authorityDeclared, setAuthorityDeclared] = useState(true);

  const [societies, setSocieties] = useState<SocietyOption[]>([]);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v1/societies")
      .then((r) => r.json())
      .then((j) => {
        if (j?.success && Array.isArray(j.data)) setSocieties(j.data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!editId) return;
    fetch(`/api/v1/listings/${encodeURIComponent(editId)}`)
      .then((r) => r.json())
      .then((j) => {
        if (!j?.success || !j.data) return;
        const l = j.data;
        setPurpose(l.purpose ?? "SALE");
        setTitle(l.title ?? "");
        setDescription(l.description ?? "");
        if (l.price?.amount) setPriceRupees(String(l.price.amount));
        if (l.property) {
          setCategory(l.property.category ?? "RESIDENTIAL");
          setSubType(l.property.subType ?? "HOUSE");
          setAreaValue(String(l.property.areaValue ?? 10));
          setAreaUnit(l.property.areaUnit ?? "MARLA");
          setMarlaStandardSqFt(l.property.marlaStandardSqFt ?? 225);
          setCity(l.property.city ?? "Sahiwal");
          setLocality(l.property.locality ?? "");
          setPhaseName(l.property.phaseName ?? "");
          setBlockName(l.property.blockName ?? "");
          setBedrooms(String(l.property.bedrooms ?? 0));
          setBathrooms(String(l.property.bathrooms ?? 0));
          setFurnished(Boolean(l.property.furnished));
          if (Array.isArray(l.property.amenities)) {
            setAmenitiesText(l.property.amenities.join(", "));
          }
        }
        if (l.societyId) setSocietyId(l.societyId);
      })
      .catch(() => {});
  }, [editId]);

  let areaPreview = "";
  try {
    const val = Number(areaValue);
    if (val > 0) {
      const conv = convertAreaAll(val, areaUnit, marlaStandardSqFt);
      areaPreview = `${conv.SQFT.toLocaleString()} sq ft • ${conv.SQYD} sq yd • ${conv.SQM} m²`;
    }
  } catch {
    areaPreview = "";
  }

  async function handleGenerateAiDesc() {
    setAiLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/ai/describe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title || `${areaValue} ${areaUnit} ${subType} in ${locality}`,
          city,
          locality,
          subType,
          purpose,
          areaLabel: `${areaValue} ${areaUnit}`,
          bedrooms: Number(bedrooms),
          bathrooms: Number(bathrooms),
          amenities: amenitiesText.split(",").map((s) => s.trim()).filter(Boolean),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || "Sign in required for AI generator");
      setDescription(json.data.en);
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI generation failed");
    } finally {
      setAiLoading(false);
    }
  }

  async function submitListing(submitImmediately: boolean) {
    setBusy(true);
    setError(null);
    try {
      const amenities = amenitiesText.split(",").map((s) => s.trim()).filter(Boolean);
      const res = editId
        ? await fetch(`/api/v1/listings/${encodeURIComponent(editId)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              purpose,
              title,
              description,
              priceRupees: Number(priceRupees),
              areaValue: Number(areaValue),
              areaUnit,
              marlaStandardSqFt,
              city,
              locality,
              phaseName: phaseName || undefined,
              blockName: blockName || undefined,
              societyId: societyId || null,
              bedrooms: Number(bedrooms),
              bathrooms: Number(bathrooms),
              furnished,
              amenities,
              changeNote: "Updated via listing editor",
            }),
          })
        : await fetch("/api/v1/listings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              category,
              subType,
              purpose,
              title,
              description,
              priceRupees: Number(priceRupees),
              areaValue: Number(areaValue),
              areaUnit,
              marlaStandardSqFt,
              province,
              district,
              city,
              locality,
              phaseName: phaseName || undefined,
              blockName: blockName || undefined,
              societyId: societyId || undefined,
              latitude: city === "Sahiwal" ? 30.6682 : 31.5204,
              longitude: city === "Sahiwal" ? 73.1114 : 74.3587,
              bedrooms: Number(bedrooms),
              bathrooms: Number(bathrooms),
              furnished,
              amenities,
              relationshipToProp,
              authorityDeclared,
              submitImmediately,
            }),
          });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(
          json.error?.details?.[0]?.message || json.error?.message || "Failed to save listing",
        );
      }

      if (editId && submitImmediately && json.data.status === "DRAFT") {
        await fetch(`/api/v1/listings/${encodeURIComponent(editId)}/submit`, { method: "POST" });
      }

      if (selectedFile) {
        const fd = new FormData();
        fd.append("file", selectedFile);
        fd.append("listingId", json.data.id);
        fd.append("folder", "public");
        const upRes = await fetch("/api/v1/media/upload", { method: "POST", body: fd });
        const upJson = await upRes.json();
        if (!upRes.ok) {
          setUploadStatus(`Listing saved, but media blocked: ${upJson.error?.message}`);
        }
      }

      router.push(`/${locale}/listings/${json.data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save listing");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-slate-900">
        {editId ? "Edit Property Listing" : "Create Property Listing"}
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        Listings start as Draft or Submitted and require independent moderator approval before appearing in active search (BR-006, BR-011).
      </p>

      {error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}
      {uploadStatus && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {uploadStatus}
        </div>
      )}

      <div className="mt-6 space-y-6">
        <Card>
          <CardHeader><CardTitle>1. Classification &amp; Purpose</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Category</label>
              <Select value={category} onChange={(e) => setCategory(e.target.value)} disabled={Boolean(editId)}>
                <option value="RESIDENTIAL">Residential</option>
                <option value="COMMERCIAL">Commercial</option>
                <option value="LAND">Land / Plot</option>
                <option value="INDUSTRIAL">Industrial</option>
                <option value="SPECIAL_PURPOSE">Special Purpose</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Subtype</label>
              <Select value={subType} onChange={(e) => setSubType(e.target.value)} disabled={Boolean(editId)}>
                <option value="HOUSE">House</option>
                <option value="FLAT">Flat</option>
                <option value="PORTION">Portion</option>
                <option value="RESIDENTIAL_PLOT">Residential Plot</option>
                <option value="COMMERCIAL_PLOT">Commercial Plot</option>
                <option value="SHOP">Shop</option>
                <option value="OFFICE">Office</option>
                <option value="WAREHOUSE">Warehouse</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Purpose</label>
              <Select value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                <option value="SALE">For Sale</option>
                <option value="RENT">For Rent</option>
                <option value="LEASE">Lease</option>
                <option value="INSTALLMENTS">Installments</option>
                <option value="WANTED">Wanted</option>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>2. Price, Area &amp; Location</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Price (PKR)</label>
                <Input type="number" value={priceRupees} onChange={(e) => setPriceRupees(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Area Value</label>
                <Input type="number" step="0.1" value={areaValue} onChange={(e) => setAreaValue(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Area Unit</label>
                <Select value={areaUnit} onChange={(e) => setAreaUnit(e.target.value as typeof areaUnit)}>
                  <option value="MARLA">Marla</option>
                  <option value="KANAL">Kanal</option>
                  <option value="SQFT">Sq Ft</option>
                  <option value="SQYD">Sq Yd</option>
                  <option value="ACRE">Acre</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Marla Standard</label>
                <Select
                  value={marlaStandardSqFt}
                  onChange={(e) => setMarlaStandardSqFt(Number(e.target.value))}
                >
                  <option value={225}>225 sq ft (Std)</option>
                  <option value={250}>250 sq ft</option>
                  <option value={272.25}>272.25 sq ft</option>
                </Select>
              </div>
            </div>
            {areaPreview && (
              <p className="rounded bg-[#F6F1E7] px-3 py-1.5 text-xs font-medium text-[#0B4F3E]">
                Normalized Area: {areaPreview}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Province</label>
                <Input value={province} onChange={(e) => setProvince(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">District</label>
                <Input value={district} onChange={(e) => setDistrict(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">City</label>
                <Input value={city} onChange={(e) => setCity(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Locality / Area</label>
                <Input value={locality} onChange={(e) => setLocality(e.target.value)} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Housing Society (Optional)</label>
                <Select value={societyId} onChange={(e) => setSocietyId(e.target.value)}>
                  <option value="">Independent / None</option>
                  {societies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.city})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Phase (Optional)</label>
                <Input value={phaseName} onChange={(e) => setPhaseName(e.target.value)} placeholder="e.g. Phase 1" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Block / Sector (Optional)</label>
                <Input value={blockName} onChange={(e) => setBlockName(e.target.value)} placeholder="e.g. Block B" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Bedrooms</label>
                <Input type="number" min={0} value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Bathrooms</label>
                <Input type="number" min={0} value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={furnished} onChange={(e) => setFurnished(e.target.checked)} />
                  Furnished Property
                </label>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Amenities (comma separated)</label>
                <Input value={amenitiesText} onChange={(e) => setAmenitiesText(e.target.value)} />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>3. Title, Description &amp; Photo</CardTitle>
            <Button type="button" variant="secondary" size="sm" onClick={handleGenerateAiDesc} disabled={aiLoading}>
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {aiLoading ? "Generating..." : "AI Draft Description"}
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Listing Title</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. 10 Marla Residential House in Farid Town, Sahiwal"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Description (min 20 chars)</label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe construction, utilities, street width, and surroundings..."
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Upload Photo (JPG/PNG/WebP — Virus &amp; Magic-byte Scanned)
              </label>
              <div className="flex items-center gap-3">
                <Upload className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="text-xs text-slate-600"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {!editId && (
          <Card>
            <CardHeader><CardTitle>4. Authority &amp; Relationship Declaration (FR-LST-027)</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <Select value={relationshipToProp} onChange={(e) => setRelationshipToProp(e.target.value)}>
                <option value="OWNER">Property Owner</option>
                <option value="AUTHORIZED_AGENT">Authorized Agent / Broker</option>
                <option value="DEVELOPER">Developer Representative</option>
                <option value="FAMILY_MEMBER">Authorized Family Member</option>
              </Select>
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={authorityDeclared}
                  onChange={(e) => setAuthorityDeclared(e.target.checked)}
                />
                I declare I am authorized to advertise this property and the particulars are accurate.
              </label>
            </CardContent>
          </Card>
        )}

        <div className="flex flex-wrap justify-end gap-3">
          <Button type="button" variant="outline" disabled={busy} onClick={() => submitListing(false)}>
            {editId ? "Save Changes" : "Save Draft"}
          </Button>
          <Button type="button" disabled={busy} onClick={() => submitListing(true)}>
            {busy ? "Submitting..." : "Save & Submit for Review"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function NewListingPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-4xl px-4 py-8 text-sm text-slate-500">Loading listing editor...</div>}>
      <ListingFormInner />
    </Suspense>
  );
}
