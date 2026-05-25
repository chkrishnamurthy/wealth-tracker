// GICS sector codes -> GraphQL Sector enum values.
// Codes from packages/shared/src/schema.ts must round-trip cleanly.
const CODE_TO_ENUM: Record<string, string> = {
  "10": "ENERGY",
  "15": "MATERIALS",
  "20": "INDUSTRIALS",
  "25": "CONSUMER",
  "30": "CONSUMER",
  "35": "HEALTHCARE",
  "40": "FINANCIALS",
  "45": "TECHNOLOGY",
  "50": "COMMUNICATION",
  "55": "UTILITIES",
  "60": "REAL_ESTATE",
};

export function sectorCodeToEnum(code: string | null | undefined): string {
  if (!code) return "TECHNOLOGY";
  return CODE_TO_ENUM[code] ?? "TECHNOLOGY";
}
