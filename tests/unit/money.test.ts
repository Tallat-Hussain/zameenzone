import { describe, it, expect } from "vitest";
import { Money } from "@/lib/money";

describe("Money helper", () => {
  it("converts rupees to BigInt paisa and back without floating-point drift", () => {
    const price = Money.fromRupees(25_000_000);
    expect(price.paisa).toBe(2_500_000_000n);
    expect(price.toWholeRupees()).toBe(25_000_000);
    expect(price.toApiJson()).toEqual({ amount: 25_000_000, currency: "PKR" });
  });

  it("formats Pakistani Crore and Lakh values accurately", () => {
    expect(Money.fromRupees(25_000_000).formatPakistani("en")).toBe("PKR 2.5 Crore");
    expect(Money.fromRupees(4_500_000).formatPakistani("en")).toBe("PKR 45 Lakh");
    expect(Money.fromRupees(85_000).formatPakistani("en")).toBe("PKR 85,000");
    expect(Money.fromRupees(25_000_000).formatPakistani("ur")).toBe("PKR 2.5 کروڑ");
  });

  it("supports addition, subtraction, and percentage calculation", () => {
    const a = Money.fromRupees(1000);
    const b = Money.fromRupees(250);
    expect(a.add(b).toWholeRupees()).toBe(1250);
    expect(a.subtract(b).toWholeRupees()).toBe(750);
    expect(a.multiplyPercent(5).toWholeRupees()).toBe(50);
  });
});
