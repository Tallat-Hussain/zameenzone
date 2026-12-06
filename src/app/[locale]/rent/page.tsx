import { Suspense } from "react";
import { SearchResultsView } from "@/components/marketplace/SearchResultsView";

export const dynamic = "force-dynamic";

export default function RentPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-8">Loading rentals...</div>}>
      <SearchResultsView defaultPurpose="RENT" />
    </Suspense>
  );
}
