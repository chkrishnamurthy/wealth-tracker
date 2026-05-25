const usdCompact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});
const usd2 = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const pct2 = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const num2 = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCurrency(value: number, currency = "USD"): string {
  if (currency === "USD") return usd2.format(value);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatCurrencyCompact(value: number): string {
  return "$" + usdCompact.format(value);
}

export function formatPercent(value: number): string {
  return pct2.format(value / 100);
}

export function formatNumber(value: number): string {
  return num2.format(value);
}

export function formatSignedPercent(value: number): string {
  const sign = value >= 0 ? "+" : "";
  return sign + pct2.format(value / 100);
}

export function formatSignedCurrency(value: number, currency = "USD"): string {
  const sign = value >= 0 ? "+" : "";
  return sign + formatCurrency(value, currency);
}

export function formatVolume(value: number): string {
  return usdCompact.format(value);
}
