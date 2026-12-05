"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-lg bg-[#0B4F3E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#083B2E] cursor-pointer"
    >
      Print / Save PDF
    </button>
  );
}
