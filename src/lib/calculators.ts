export interface MortgageInput {
  propertyPrice: number;
  downPaymentPct: number;
  annualRatePct: number;
  years: number;
}

export interface MortgageResult {
  principal: number;
  downPayment: number;
  monthlyPayment: number;
  totalPayment: number;
  totalInterest: number;
  months: number;
  disclaimer: string;
}

/**
 * Fixed-rate financing formula per SRS §19:
 * M = P * r * (1+r)^n / ((1+r)^n - 1), or P / n when r === 0.
 */
export function calculateMortgage(input: MortgageInput): MortgageResult {
  const { propertyPrice, downPaymentPct, annualRatePct, years } = input;
  if (propertyPrice <= 0 || years <= 0 || downPaymentPct < 0 || downPaymentPct >= 100 || annualRatePct < 0) {
    throw new Error("Invalid mortgage parameters");
  }

  const downPayment = (propertyPrice * downPaymentPct) / 100;
  const principal = propertyPrice - downPayment;
  const months = Math.round(years * 12);
  const monthlyRate = annualRatePct / 100 / 12;

  let monthlyPayment: number;
  if (monthlyRate === 0) {
    monthlyPayment = principal / months;
  } else {
    const factor = Math.pow(1 + monthlyRate, months);
    monthlyPayment = (principal * monthlyRate * factor) / (factor - 1);
  }

  const totalPayment = monthlyPayment * months;
  const totalInterest = totalPayment - principal;

  return {
    principal: Math.round(principal),
    downPayment: Math.round(downPayment),
    monthlyPayment: Math.round(monthlyPayment),
    totalPayment: Math.round(totalPayment),
    totalInterest: Math.round(totalInterest),
    months,
    disclaimer:
      "Illustrative fixed-rate estimate only. Excludes fees, taxes, and insurance; Islamic and variable-rate products require separate models.",
  };
}

export interface InstallmentInput {
  totalPrice: number;
  downPaymentPct: number;
  possessionPct: number;
  months: number;
}

export function calculateInstallmentPlan(input: InstallmentInput) {
  const { totalPrice, downPaymentPct, possessionPct, months } = input;
  if (totalPrice <= 0 || months <= 0 || downPaymentPct + possessionPct >= 100) {
    throw new Error("Invalid installment parameters");
  }
  const downPayment = Math.round((totalPrice * downPaymentPct) / 100);
  const onPossession = Math.round((totalPrice * possessionPct) / 100);
  const remaining = totalPrice - downPayment - onPossession;
  const monthlyInstallment = Math.round(remaining / months);
  return {
    totalPrice,
    downPayment,
    onPossession,
    remaining,
    monthlyInstallment,
    months,
  };
}

export function calculateConstructionCost(
  coveredAreaSqFt: number,
  ratePerSqFt: number,
  finishQuality: "GREY" | "STANDARD" | "LUXURY" = "STANDARD",
) {
  if (coveredAreaSqFt <= 0 || ratePerSqFt <= 0) {
    throw new Error("Area and rate must be positive");
  }
  const multiplier = finishQuality === "GREY" ? 0.6 : finishQuality === "LUXURY" ? 1.35 : 1;
  const effectiveRate = Math.round(ratePerSqFt * multiplier);
  const totalCost = Math.round(coveredAreaSqFt * effectiveRate);
  return {
    coveredAreaSqFt,
    effectiveRate,
    totalCost,
    breakdown: {
      structure: Math.round(totalCost * 0.48),
      finishing: Math.round(totalCost * 0.34),
      mepAndFixtures: Math.round(totalCost * 0.18),
    },
    disclaimer: "Illustrative estimate based on admin-configurable rates; contractor quotes may vary.",
  };
}

export function calculateRentalYield(propertyPrice: number, monthlyRent: number, annualExpenses = 0) {
  if (propertyPrice <= 0 || monthlyRent < 0) {
    throw new Error("Invalid rental yield input");
  }
  const annualRent = monthlyRent * 12;
  const netAnnual = annualRent - annualExpenses;
  return {
    annualRent,
    grossYieldPct: Math.round((annualRent / propertyPrice) * 10000) / 100,
    netYieldPct: Math.round((netAnnual / propertyPrice) * 10000) / 100,
  };
}

export function calculateRoi(purchasePrice: number, currentOrExitValue: number, netRentCollected = 0, years = 1) {
  if (purchasePrice <= 0 || years <= 0) {
    throw new Error("Invalid ROI input");
  }
  const totalGain = currentOrExitValue - purchasePrice + netRentCollected;
  const totalRoiPct = (totalGain / purchasePrice) * 100;
  const annualizedRoiPct = (Math.pow((purchasePrice + totalGain) / purchasePrice, 1 / years) - 1) * 100;
  return {
    totalGain: Math.round(totalGain),
    totalRoiPct: Math.round(totalRoiPct * 100) / 100,
    annualizedRoiPct: Math.round(annualizedRoiPct * 100) / 100,
  };
}

export function calculateAffordability(monthlyIncome: number, existingDebt: number, downPaymentCash: number, annualRatePct: number, years: number) {
  const maxMonthlyInstallment = Math.max(0, monthlyIncome * 0.45 - existingDebt);
  const months = years * 12;
  const r = annualRatePct / 100 / 12;
  const maxLoan =
    r === 0
      ? maxMonthlyInstallment * months
      : (maxMonthlyInstallment * (Math.pow(1 + r, months) - 1)) / (r * Math.pow(1 + r, months));
  return {
    maxMonthlyInstallment: Math.round(maxMonthlyInstallment),
    maxLoanAmount: Math.round(maxLoan),
    maxPropertyBudget: Math.round(maxLoan + downPaymentCash),
  };
}

export function calculateConfigurableTaxes(
  propertyValue: number,
  rates: {
    stampDutyPct: number;
    cvtPct: number;
    tmaFeePct: number;
    filerAdvanceTaxPct: number;
    nonFilerAdvanceTaxPct: number;
    cgtPct: number;
    agentCommissionPct: number;
  },
  options: { isFiler: boolean; gainAmount?: number } = { isFiler: true },
) {
  const stampDuty = Math.round((propertyValue * rates.stampDutyPct) / 100);
  const cvt = Math.round((propertyValue * rates.cvtPct) / 100);
  const tmaFee = Math.round((propertyValue * rates.tmaFeePct) / 100);
  const advanceTaxPct = options.isFiler ? rates.filerAdvanceTaxPct : rates.nonFilerAdvanceTaxPct;
  const advanceTax = Math.round((propertyValue * advanceTaxPct) / 100);
  const cgt = options.gainAmount && options.gainAmount > 0 ? Math.round((options.gainAmount * rates.cgtPct) / 100) : 0;
  const agentCommission = Math.round((propertyValue * rates.agentCommissionPct) / 100);

  return {
    stampDuty,
    cvt,
    tmaFee,
    advanceTax,
    cgt,
    agentCommission,
    totalTransferTaxes: stampDuty + cvt + tmaFee + advanceTax,
    disclaimer:
      "Illustrative configurable rates only — verify applicable DC/FBR/provincial rates with the relevant authority.",
  };
}
