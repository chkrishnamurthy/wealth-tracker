export type TransactionType = "BUY" | "SELL" | "DIVIDEND" | "SPLIT";

export type Sector =
  | "TECHNOLOGY"
  | "FINANCIALS"
  | "HEALTHCARE"
  | "CONSUMER"
  | "ENERGY"
  | "INDUSTRIALS"
  | "UTILITIES"
  | "MATERIALS"
  | "REAL_ESTATE"
  | "COMMUNICATION";

export interface Quote {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  dayHigh: number;
  dayLow: number;
  previousClose: number;
  timestamp: number;
}

export interface Stock {
  symbol: string;
  name: string;
  exchange: string;
  sector: Sector;
  logoUrl?: string | null;
}
