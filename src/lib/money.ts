/**
 * Money helper storing values as integer minor units (BigInt paisa: 1 PKR = 100 paisa).
 * Prevents floating-point rounding errors while formatting Pakistani currency conventions
 * (Crore / Lakh) and serializing clean integer PKR amounts for public API DTOs.
 */
export class Money {
  readonly paisa: bigint;
  readonly currency: string;

  private constructor(paisa: bigint, currency = "PKR") {
    this.paisa = paisa;
    this.currency = currency;
  }

  static fromPaisa(paisa: bigint | number | string, currency = "PKR"): Money {
    return new Money(BigInt(paisa), currency);
  }

  static fromRupees(rupees: number | string, currency = "PKR"): Money {
    const numeric = typeof rupees === "string" ? Number(rupees) : rupees;
    if (!Number.isFinite(numeric)) {
      throw new Error("Invalid rupee amount");
    }
    return new Money(BigInt(Math.round(numeric * 100)), currency);
  }

  toRupees(): number {
    return Number(this.paisa) / 100;
  }

  toWholeRupees(): number {
    return Math.round(Number(this.paisa) / 100);
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.paisa + other.paisa, this.currency);
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.paisa - other.paisa, this.currency);
  }

  multiplyPercent(pct: number): Money {
    if (!Number.isFinite(pct) || pct < 0) {
      throw new Error("Invalid percentage");
    }
    const basisPoints = BigInt(Math.round(pct * 100));
    return new Money((this.paisa * basisPoints) / 10000n, this.currency);
  }

  isPositive(): boolean {
    return this.paisa > 0n;
  }

  isNegative(): boolean {
    return this.paisa < 0n;
  }

  private assertSameCurrency(other: Money) {
    if (this.currency !== other.currency) {
      throw new Error(`Currency mismatch: ${this.currency} vs ${other.currency}`);
    }
  }

  /**
   * Formats in Pakistani system: PKR 2.5 Crore, PKR 45 Lakh, PKR 85,000
   */
  formatPakistani(locale: "en" | "ur" = "en"): string {
    const rupees = this.toRupees();
    const abs = Math.abs(rupees);
    const sign = rupees < 0 ? "-" : "";

    if (abs >= 10_000_000) {
      const crore = (abs / 10_000_000).toFixed(2).replace(/\.?0+$/, "");
      return locale === "ur"
        ? `${sign}PKR ${crore} کروڑ`
        : `${sign}PKR ${crore} Crore`;
    }
    if (abs >= 100_000) {
      const lakh = (abs / 100_000).toFixed(2).replace(/\.?0+$/, "");
      return locale === "ur"
        ? `${sign}PKR ${lakh} لاکھ`
        : `${sign}PKR ${lakh} Lakh`;
    }
    if (abs >= 1_000) {
      const formatted = Math.round(abs).toLocaleString("en-PK");
      return `${sign}PKR ${formatted}`;
    }
    return `${sign}PKR ${abs.toFixed(0)}`;
  }

  toApiJson(): { amount: number; currency: string } {
    return {
      amount: this.toWholeRupees(),
      currency: this.currency,
    };
  }
}

export function formatPaisaPakistani(
  paisa: bigint | number | string,
  locale: "en" | "ur" = "en",
): string {
  return Money.fromPaisa(paisa).formatPakistani(locale);
}
