"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { AreaUnit } from "@/lib/constants";
import { convertAreaAll } from "@/lib/units";
import {
  calculateAffordability,
  calculateConfigurableTaxes,
  calculateConstructionCost,
  calculateInstallmentPlan,
  calculateMortgage,
  calculateRentalYield,
  calculateRoi,
} from "@/lib/calculators";

export default function ToolsPage() {
  const locale = useLocale();

  // Area converter
  const [areaVal, setAreaVal] = useState("5");
  const [areaUnit, setAreaUnit] = useState<AreaUnit>("MARLA");
  const [marlaStd, setMarlaStd] = useState(225);

  // Mortgage
  const [propPrice, setPropPrice] = useState("15000000");
  const [downPct, setDownPct] = useState("30");
  const [ratePct, setRatePct] = useState("12");
  const [years, setYears] = useState("20");

  // Construction
  const [coveredSqFt, setCoveredSqFt] = useState("2250");
  const [finish, setFinish] = useState<"GREY" | "STANDARD" | "LUXURY">("STANDARD");

  // Yield & ROI
  const [monthlyRent, setMonthlyRent] = useState("75000");
  const [exitValue, setExitValue] = useState("21000000");

  // Tax presets (illustrative)
  const [isFiler, setIsFiler] = useState(true);
  const [gainAmt, setGainAmt] = useState("3000000");

  // Affordability
  const [income, setIncome] = useState("350000");
  const [debt, setDebt] = useState("25000");

  let converted = null;
  try {
    if (Number(areaVal) > 0) converted = convertAreaAll(Number(areaVal), areaUnit, marlaStd);
  } catch {
    converted = null;
  }

  let mortgage = null;
  try {
    mortgage = calculateMortgage({
      propertyPrice: Number(propPrice),
      downPaymentPct: Number(downPct),
      annualRatePct: Number(ratePct),
      years: Number(years),
    });
  } catch {
    mortgage = null;
  }

  let installment = null;
  try {
    installment = calculateInstallmentPlan({
      totalPrice: Number(propPrice),
      downPaymentPct: Number(downPct),
      possessionPct: 15,
      months: 36,
    });
  } catch {
    installment = null;
  }

  const construction =
    Number(coveredSqFt) > 0 ? calculateConstructionCost(Number(coveredSqFt), 4800, finish) : null;
  const yieldRes =
    Number(propPrice) > 0 ? calculateRentalYield(Number(propPrice), Number(monthlyRent)) : null;
  const roiRes =
    Number(propPrice) > 0 ? calculateRoi(Number(propPrice), Number(exitValue), Number(monthlyRent) * 36, 3) : null;
  const taxRes =
    Number(propPrice) > 0
      ? calculateConfigurableTaxes(
          Number(propPrice),
          {
            stampDutyPct: 2,
            cvtPct: 1,
            tmaFeePct: 1,
            filerAdvanceTaxPct: 3,
            nonFilerAdvanceTaxPct: 10.5,
            cgtPct: 15,
            agentCommissionPct: 2,
          },
          { isFiler, gainAmount: Number(gainAmt) },
        )
      : null;
  const affordRes = calculateAffordability(Number(income), Number(debt), Number(propPrice) * 0.2, Number(ratePct), Number(years));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Property Calculators &amp; Area Unit Converter
          </h1>
          <p className="text-sm text-slate-600">
            Pakistani marla/kanal standards, fixed-rate home financing, construction, yield, ROI, and illustrative tax calculators.
          </p>
        </div>
        <Link
          href={`/${locale}/tools/valuation`}
          className="rounded-lg bg-[#0B4F3E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#083B2E]"
        >
          AI Valuation Tool (AVM)
        </Link>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Area Converter */}
        <Card>
          <CardHeader><CardTitle>Area Unit Converter (BR-005)</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid grid-cols-3 gap-2">
              <Input type="number" value={areaVal} onChange={(e) => setAreaVal(e.target.value)} min={0.01} step="0.01" />
              <Select value={areaUnit} onChange={(e) => setAreaUnit(e.target.value as AreaUnit)}>
                <option value="MARLA">Marla</option>
                <option value="KANAL">Kanal</option>
                <option value="SQFT">Sq Ft</option>
                <option value="SQYD">Sq Yards</option>
                <option value="SQM">Sq Meters</option>
                <option value="ACRE">Acre</option>
                <option value="HECTARE">Hectare</option>
              </Select>
              <Select value={marlaStd} onChange={(e) => setMarlaStd(Number(e.target.value))}>
                <option value={225}>225 sq ft/Marla</option>
                <option value={250}>250 sq ft/Marla</option>
                <option value={272.25}>272.25 sq ft/Marla</option>
              </Select>
            </div>
            {converted && (
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
                <div>Sq Feet: <strong>{converted.SQFT.toLocaleString()}</strong></div>
                <div>Sq Yards: <strong>{converted.SQYD.toLocaleString()}</strong></div>
                <div>Sq Meters: <strong>{converted.SQM.toLocaleString()}</strong></div>
                <div>Marla: <strong>{converted.MARLA}</strong></div>
                <div>Kanal: <strong>{converted.KANAL}</strong></div>
                <div>Acre: <strong>{converted.ACRE}</strong></div>
                <div>Hectare: <strong>{converted.HECTARE}</strong></div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Home Financing */}
        <Card>
          <CardHeader><CardTitle>Home Financing &amp; Installment Calculator</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-slate-600">Property Price (PKR)</label>
                <Input type="number" value={propPrice} onChange={(e) => setPropPrice(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-slate-600">Down Payment (%)</label>
                <Input type="number" value={downPct} onChange={(e) => setDownPct(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-slate-600">Annual Rate (%)</label>
                <Input type="number" step="0.1" value={ratePct} onChange={(e) => setRatePct(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-slate-600">Tenure (Years)</label>
                <Input type="number" value={years} onChange={(e) => setYears(e.target.value)} />
              </div>
            </div>
            {mortgage && (
              <div className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-950 space-y-1">
                <p>Principal Financed: <strong>PKR {mortgage.principal.toLocaleString()}</strong></p>
                <p>Monthly Fixed Payment: <strong>PKR {mortgage.monthlyPayment.toLocaleString()}</strong></p>
                {installment && (
                  <p>36-Mo Developer Plan (15% possession): <strong>PKR {installment.monthlyInstallment.toLocaleString()}/mo</strong></p>
                )}
                <p className="text-[11px] text-emerald-800">{mortgage.disclaimer}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Construction & Yield/ROI */}
        <Card>
          <CardHeader><CardTitle>Construction Cost, Rental Yield &amp; ROI</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-slate-600">Covered Area (sq ft)</label>
                <Input type="number" value={coveredSqFt} onChange={(e) => setCoveredSqFt(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-slate-600">Finish Quality</label>
                <Select value={finish} onChange={(e) => setFinish(e.target.value as typeof finish)}>
                  <option value="GREY">Grey Structure</option>
                  <option value="STANDARD">Standard Finish</option>
                  <option value="LUXURY">Luxury Finish</option>
                </Select>
              </div>
              <div>
                <label className="text-xs text-slate-600">Monthly Rent (PKR)</label>
                <Input type="number" value={monthlyRent} onChange={(e) => setMonthlyRent(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-slate-600">3-Year Exit Value (PKR)</label>
                <Input type="number" value={exitValue} onChange={(e) => setExitValue(e.target.value)} />
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 text-xs space-y-1">
              {construction && <p>Est. Construction Cost: <strong>PKR {construction.totalCost.toLocaleString()}</strong></p>}
              {yieldRes && <p>Gross Rental Yield: <strong>{yieldRes.grossYieldPct}%</strong></p>}
              {roiRes && <p>3-Year Total ROI (incl. rent): <strong>{roiRes.totalRoiPct}%</strong> ({roiRes.annualizedRoiPct}% p.a.)</p>}
            </div>
          </CardContent>
        </Card>

        {/* Tax & Affordability */}
        <Card>
          <CardHeader><CardTitle>Transfer Taxes, CGT, Commission &amp; Affordability</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs text-slate-600">Monthly Income</label>
                <Input type="number" value={income} onChange={(e) => setIncome(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-slate-600">Existing Debt</label>
                <Input type="number" value={debt} onChange={(e) => setDebt(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-slate-600">Capital Gain (PKR)</label>
                <Input type="number" value={gainAmt} onChange={(e) => setGainAmt(e.target.value)} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input type="checkbox" checked={isFiler} onChange={(e) => setIsFiler(e.target.checked)} />
              Active FBR Tax Filer (configurable illustrative rates)
            </label>
            {taxRes && (
              <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
                <p>Illustrative Transfer Taxes (Stamp + CVT + TMA + Advance): <strong>PKR {taxRes.totalTransferTaxes.toLocaleString()}</strong></p>
                <p>Illustrative CGT: <strong>PKR {taxRes.cgt.toLocaleString()}</strong> &bull; Agent Commission (2%): <strong>PKR {taxRes.agentCommission.toLocaleString()}</strong></p>
                <p>Max Affordable Property Budget: <strong>PKR {affordRes.maxPropertyBudget.toLocaleString()}</strong></p>
                <p className="text-[11px] text-amber-800">{taxRes.disclaimer}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
