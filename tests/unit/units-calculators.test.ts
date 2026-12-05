import { describe, it, expect } from "vitest";
import { toSquareFeet, convertArea, SQFT_PER_ACRE, SQM_PER_SQFT } from "@/lib/units";
import { calculateMortgage } from "@/lib/calculators";

describe("Area conversions (SRS §19, BR-005)", () => {
  it("converts 5 marla at 225 sq ft/marla to 1,125 sq ft", () => {
    expect(toSquareFeet(5, "MARLA", 225)).toBe(1125);
  });

  it("converts 10 marla at 225 sq ft/marla to 2,250 sq ft", () => {
    expect(toSquareFeet(10, "MARLA", 225)).toBe(2250);
  });

  it("supports 250 and 272.25 marla conventions and 20 marla per kanal", () => {
    expect(toSquareFeet(1, "KANAL", 225)).toBe(4500);
    expect(toSquareFeet(1, "KANAL", 250)).toBe(5000);
    expect(toSquareFeet(1, "KANAL", 272.25)).toBe(5445);
    expect(convertArea(1, "ACRE", "SQFT")).toBe(SQFT_PER_ACRE);
    expect(convertArea(100, "SQFT", "SQM")).toBeCloseTo(100 * SQM_PER_SQFT, 6);
  });
});

describe("Mortgage formula (SRS §19)", () => {
  it("computes PKR 15M, 30% down, 12% annual, 20 years -> principal 10.5M, monthly ~115,614", () => {
    const res = calculateMortgage({
      propertyPrice: 15_000_000,
      downPaymentPct: 30,
      annualRatePct: 12,
      years: 20,
    });
    expect(res.principal).toBe(10_500_000);
    expect(Math.abs(res.monthlyPayment - 115_614)).toBeLessThanOrEqual(2);
  });

  it("computes P / n when annual interest rate is 0%", () => {
    const res = calculateMortgage({
      propertyPrice: 12_000_000,
      downPaymentPct: 0,
      annualRatePct: 0,
      years: 10,
    });
    expect(res.principal).toBe(12_000_000);
    expect(res.monthlyPayment).toBe(100_000);
  });
});
