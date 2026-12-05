import { AreaUnit, MarlaStandard } from "./constants";

export const SQFT_PER_SQYD = 9;
export const SQFT_PER_ACRE = 43_560;
export const SQM_PER_SQFT = 0.09290304;
export const SQFT_PER_SQM = 1 / SQM_PER_SQFT;
export const SQFT_PER_HECTARE = 10_000 * SQFT_PER_SQM;
export const MARLA_PER_KANAL = 20;

export function toSquareFeet(
  value: number,
  unit: AreaUnit,
  marlaStandardSqFt: number = 225,
): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Area value must be positive");
  }
  if (!Number.isFinite(marlaStandardSqFt) || marlaStandardSqFt <= 0) {
    throw new Error("Invalid marla standard");
  }

  switch (unit) {
    case "SQFT":
      return value;
    case "SQYD":
      return value * SQFT_PER_SQYD;
    case "SQM":
      return value * SQFT_PER_SQM;
    case "MARLA":
      return value * marlaStandardSqFt;
    case "KANAL":
      return value * MARLA_PER_KANAL * marlaStandardSqFt;
    case "ACRE":
      return value * SQFT_PER_ACRE;
    case "HECTARE":
      return value * SQFT_PER_HECTARE;
  }
}

export function fromSquareFeet(
  sqFt: number,
  targetUnit: AreaUnit,
  marlaStandardSqFt: number = 225,
): number {
  if (!Number.isFinite(sqFt) || sqFt < 0) {
    throw new Error("Square feet must be non-negative");
  }
  switch (targetUnit) {
    case "SQFT":
      return sqFt;
    case "SQYD":
      return sqFt / SQFT_PER_SQYD;
    case "SQM":
      return sqFt * SQM_PER_SQFT;
    case "MARLA":
      return sqFt / marlaStandardSqFt;
    case "KANAL":
      return sqFt / (MARLA_PER_KANAL * marlaStandardSqFt);
    case "ACRE":
      return sqFt / SQFT_PER_ACRE;
    case "HECTARE":
      return sqFt / SQFT_PER_HECTARE;
  }
}

export function convertArea(
  value: number,
  fromUnit: AreaUnit,
  toUnit: AreaUnit,
  marlaStandardSqFt: MarlaStandard | number = 225,
): number {
  const sqFt = toSquareFeet(value, fromUnit, marlaStandardSqFt);
  return fromSquareFeet(sqFt, toUnit, marlaStandardSqFt);
}

export function convertAreaAll(
  value: number,
  fromUnit: AreaUnit,
  marlaStandardSqFt: number = 225,
): Record<AreaUnit, number> {
  const sqFt = toSquareFeet(value, fromUnit, marlaStandardSqFt);
  return {
    SQFT: round2(sqFt),
    SQYD: round2(fromSquareFeet(sqFt, "SQYD", marlaStandardSqFt)),
    SQM: round2(fromSquareFeet(sqFt, "SQM", marlaStandardSqFt)),
    MARLA: round2(fromSquareFeet(sqFt, "MARLA", marlaStandardSqFt)),
    KANAL: round2(fromSquareFeet(sqFt, "KANAL", marlaStandardSqFt)),
    ACRE: round4(fromSquareFeet(sqFt, "ACRE", marlaStandardSqFt)),
    HECTARE: round4(fromSquareFeet(sqFt, "HECTARE", marlaStandardSqFt)),
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}
