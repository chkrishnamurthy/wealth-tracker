import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();
const DEV_USER_ID = "dev-user";

const SECTORS = [
  { code: "10", name: "Energy" },
  { code: "15", name: "Materials" },
  { code: "20", name: "Industrials" },
  { code: "25", name: "Consumer Discretionary" },
  { code: "30", name: "Consumer Staples" },
  { code: "35", name: "Health Care" },
  { code: "40", name: "Financials" },
  { code: "45", name: "Information Technology" },
  { code: "50", name: "Communication Services" },
  { code: "55", name: "Utilities" },
  { code: "60", name: "Real Estate" },
];

const INDUSTRIES = [
  { code: "451020", name: "Technology Hardware, Storage & Peripherals", sectorCode: "45" },
  { code: "451030", name: "Software", sectorCode: "45" },
  { code: "451010", name: "Semiconductors & Semiconductor Equipment", sectorCode: "45" },
  { code: "501010", name: "Diversified Telecommunication Services", sectorCode: "50" },
  { code: "502020", name: "Entertainment", sectorCode: "50" },
  { code: "502030", name: "Interactive Media & Services", sectorCode: "50" },
  { code: "401010", name: "Banks", sectorCode: "40" },
  { code: "402020", name: "Consumer Finance", sectorCode: "40" },
  { code: "255030", name: "Broadline Retail", sectorCode: "25" },
  { code: "251020", name: "Automobiles", sectorCode: "25" },
  { code: "302010", name: "Beverages", sectorCode: "30" },
  { code: "303020", name: "Household Products", sectorCode: "30" },
  { code: "301010", name: "Food & Staples Retailing", sectorCode: "30" },
  { code: "101020", name: "Oil, Gas & Consumable Fuels", sectorCode: "10" },
];

const EXCHANGES = [
  { code: "NASDAQ", name: "Nasdaq Stock Market", country: "US", timezone: "America/New_York", openTime: "09:30", closeTime: "16:00", currency: "USD" },
  { code: "NYSE", name: "New York Stock Exchange", country: "US", timezone: "America/New_York", openTime: "09:30", closeTime: "16:00", currency: "USD" },
];

interface StockSeed {
  symbol: string;
  name: string;
  exchangeCode: "NASDAQ" | "NYSE";
  sectorCode: string;
  industryCode: string;
  marketCap: number;
  peRatio: number;
  dividendYield: number | null;
  yearHigh: number;
  yearLow: number;
  avgVolume: number;
  founded: number;
  employees: number;
  website: string;
  description: string;
  basePrice: number;
}

const STOCKS: StockSeed[] = [
  { symbol: "AAPL",  name: "Apple Inc.",                exchangeCode: "NASDAQ", sectorCode: "45", industryCode: "451020", marketCap: 3_010_000_000_000, peRatio: 32.4,  dividendYield: 0.45, yearHigh: 237.49,  yearLow: 164.08, avgVolume: 52_300_000, founded: 1976, employees: 161_000,   website: "apple.com",                description: "Designs, manufactures, and markets smartphones, personal computers, tablets, wearables, and accessories worldwide.", basePrice: 192.5 },
  { symbol: "MSFT",  name: "Microsoft Corp.",           exchangeCode: "NASDAQ", sectorCode: "45", industryCode: "451030", marketCap: 3_220_000_000_000, peRatio: 36.1,  dividendYield: 0.72, yearHigh: 468.35,  yearLow: 309.45, avgVolume: 22_100_000, founded: 1975, employees: 228_000,   website: "microsoft.com",            description: "Develops, licenses, and supports software, services, devices, and solutions worldwide.",                              basePrice: 432.1 },
  { symbol: "GOOGL", name: "Alphabet Inc.",             exchangeCode: "NASDAQ", sectorCode: "50", industryCode: "502030", marketCap: 2_200_000_000_000, peRatio: 26.5,  dividendYield: 0.45, yearHigh: 191.75,  yearLow: 127.9,  avgVolume: 24_500_000, founded: 1998, employees: 182_000,   website: "abc.xyz",                  description: "Provides online advertising services, search, cloud computing, software, and hardware.",                              basePrice: 178.2 },
  { symbol: "AMZN",  name: "Amazon.com Inc.",           exchangeCode: "NASDAQ", sectorCode: "25", industryCode: "255030", marketCap: 1_950_000_000_000, peRatio: 48.2,  dividendYield: null, yearHigh: 201.2,   yearLow: 142.81, avgVolume: 38_400_000, founded: 1994, employees: 1_525_000, website: "amazon.com",               description: "Engages in retail sale of consumer products, advertising, and subscriptions services through online and physical stores.", basePrice: 186.3 },
  { symbol: "NVDA",  name: "NVIDIA Corp.",              exchangeCode: "NASDAQ", sectorCode: "45", industryCode: "451010", marketCap: 2_160_000_000_000, peRatio: 62.0,  dividendYield: 0.03, yearHigh: 974.0,   yearLow: 393.5,  avgVolume: 45_600_000, founded: 1993, employees: 29_600,    website: "nvidia.com",               description: "Provides graphics, compute and networking solutions for AI, data centers, and gaming.",                                basePrice: 875.4 },
  { symbol: "META",  name: "Meta Platforms Inc.",       exchangeCode: "NASDAQ", sectorCode: "50", industryCode: "502030", marketCap: 1_290_000_000_000, peRatio: 28.7,  dividendYield: 0.39, yearHigh: 542.81,  yearLow: 313.66, avgVolume: 16_700_000, founded: 2004, employees: 67_300,    website: "meta.com",                 description: "Operates social networking platforms including Facebook, Instagram, WhatsApp, and Threads.",                          basePrice: 502.8 },
  { symbol: "TSLA",  name: "Tesla Inc.",                exchangeCode: "NASDAQ", sectorCode: "25", industryCode: "251020", marketCap: 783_000_000_000,   peRatio: 71.5,  dividendYield: null, yearHigh: 299.29,  yearLow: 138.8,  avgVolume: 95_400_000, founded: 2003, employees: 140_473,   website: "tesla.com",                description: "Designs, develops, manufactures, and sells electric vehicles and energy generation and storage systems.",             basePrice: 245.6 },
  { symbol: "AVGO",  name: "Broadcom Inc.",             exchangeCode: "NASDAQ", sectorCode: "45", industryCode: "451010", marketCap: 754_000_000_000,   peRatio: 49.2,  dividendYield: 1.31, yearHigh: 1851.0,  yearLow: 760.5,  avgVolume: 12_300_000, founded: 1991, employees: 20_000,    website: "broadcom.com",             description: "Designs and supplies semiconductor and infrastructure software solutions.",                                            basePrice: 1620.0 },
  { symbol: "AMD",   name: "Advanced Micro Devices",    exchangeCode: "NASDAQ", sectorCode: "45", industryCode: "451010", marketCap: 257_000_000_000,   peRatio: 196.0, dividendYield: null, yearHigh: 227.3,   yearLow: 116.37, avgVolume: 42_800_000, founded: 1969, employees: 26_000,    website: "amd.com",                  description: "Operates as a semiconductor company that develops computer processors and related technologies.",                     basePrice: 158.9 },
  { symbol: "NFLX",  name: "Netflix Inc.",              exchangeCode: "NASDAQ", sectorCode: "50", industryCode: "502020", marketCap: 294_000_000_000,   peRatio: 42.8,  dividendYield: null, yearHigh: 736.4,   yearLow: 410.5,  avgVolume: 4_200_000,  founded: 1997, employees: 13_000,    website: "netflix.com",              description: "Provides entertainment services with TV series, documentaries, feature films, and mobile games.",                     basePrice: 685.2 },
  { symbol: "JPM",   name: "JPMorgan Chase & Co.",      exchangeCode: "NYSE",   sectorCode: "40", industryCode: "401010", marketCap: 569_000_000_000,   peRatio: 12.3,  dividendYield: 2.31, yearHigh: 219.2,   yearLow: 170.45, avgVolume: 9_100_000,  founded: 1799, employees: 309_000,   website: "jpmorganchase.com",        description: "Financial services firm offering investment banking, financial services, asset management, and private banking.",    basePrice: 198.4 },
  { symbol: "V",     name: "Visa Inc.",                 exchangeCode: "NYSE",   sectorCode: "40", industryCode: "402020", marketCap: 583_000_000_000,   peRatio: 31.2,  dividendYield: 0.74, yearHigh: 290.96,  yearLow: 252.7,  avgVolume: 5_600_000,  founded: 1958, employees: 28_800,    website: "visa.com",                 description: "Operates as a payments technology company worldwide facilitating digital payments among consumers and businesses.",  basePrice: 282.5 },
  { symbol: "MA",    name: "Mastercard Inc.",           exchangeCode: "NYSE",   sectorCode: "40", industryCode: "402020", marketCap: 442_000_000_000,   peRatio: 38.6,  dividendYield: 0.55, yearHigh: 504.05,  yearLow: 411.0,  avgVolume: 2_700_000,  founded: 1966, employees: 33_400,    website: "mastercard.com",           description: "Provides transaction processing and other payment-related products and services.",                                    basePrice: 478.3 },
  { symbol: "WMT",   name: "Walmart Inc.",              exchangeCode: "NYSE",   sectorCode: "30", industryCode: "301010", marketCap: 644_000_000_000,   peRatio: 30.1,  dividendYield: 1.04, yearHigh: 84.2,    yearLow: 58.34,  avgVolume: 15_300_000, founded: 1962, employees: 2_100_000, website: "walmart.com",              description: "Engages in retail, wholesale, other units, and eCommerce worldwide.",                                                  basePrice: 80.2 },
  { symbol: "XOM",   name: "Exxon Mobil Corp.",         exchangeCode: "NYSE",   sectorCode: "10", industryCode: "101020", marketCap: 469_000_000_000,   peRatio: 13.4,  dividendYield: 3.2,  yearHigh: 126.34,  yearLow: 95.77,  avgVolume: 14_200_000, founded: 1870, employees: 61_500,    website: "exxonmobil.com",           description: "Explores for and produces crude oil and natural gas worldwide.",                                                       basePrice: 118.7 },
  { symbol: "CVX",   name: "Chevron Corp.",             exchangeCode: "NYSE",   sectorCode: "10", industryCode: "101020", marketCap: 293_000_000_000,   peRatio: 14.8,  dividendYield: 4.1,  yearHigh: 167.11,  yearLow: 135.37, avgVolume: 8_900_000,  founded: 1879, employees: 45_600,    website: "chevron.com",              description: "Engages in integrated energy and chemicals operations worldwide.",                                                     basePrice: 159.8 },
  { symbol: "PG",    name: "Procter & Gamble Co.",      exchangeCode: "NYSE",   sectorCode: "30", industryCode: "303020", marketCap: 392_000_000_000,   peRatio: 28.0,  dividendYield: 2.35, yearHigh: 177.95,  yearLow: 141.45, avgVolume: 6_400_000,  founded: 1837, employees: 108_000,   website: "pg.com",                   description: "Provides branded consumer packaged goods to consumers worldwide.",                                                     basePrice: 167.1 },
  { symbol: "KO",    name: "Coca-Cola Co.",             exchangeCode: "NYSE",   sectorCode: "30", industryCode: "302010", marketCap: 269_000_000_000,   peRatio: 26.5,  dividendYield: 3.13, yearHigh: 73.53,   yearLow: 57.92,  avgVolume: 13_700_000, founded: 1892, employees: 79_000,    website: "coca-colacompany.com",     description: "Manufactures, markets, and sells various nonalcoholic beverages worldwide.",                                           basePrice: 62.4 },
  { symbol: "PEP",   name: "PepsiCo Inc.",              exchangeCode: "NASDAQ", sectorCode: "30", industryCode: "302010", marketCap: 230_000_000_000,   peRatio: 25.4,  dividendYield: 3.4,  yearHigh: 183.41,  yearLow: 156.97, avgVolume: 5_900_000,  founded: 1898, employees: 318_000,   website: "pepsico.com",              description: "Manufactures, markets, distributes, and sells various beverages and convenient foods worldwide.",                     basePrice: 168.3 },
  { symbol: "DIS",   name: "Walt Disney Co.",           exchangeCode: "NYSE",   sectorCode: "50", industryCode: "502020", marketCap: 173_000_000_000,   peRatio: 38.9,  dividendYield: 0.74, yearHigh: 123.74,  yearLow: 83.91,  avgVolume: 11_200_000, founded: 1923, employees: 225_000,   website: "thewaltdisneycompany.com", description: "Operates as an entertainment company worldwide across parks, media networks, and streaming.",                          basePrice: 95.6 },
];

const TRANSACTIONS = [
  { symbol: "AAPL",  type: "BUY"  as const, quantity: 25, price: 165.4, daysAgo: 120 },
  { symbol: "AAPL",  type: "BUY"  as const, quantity: 10, price: 178.2, daysAgo: 60 },
  { symbol: "MSFT",  type: "BUY"  as const, quantity: 18, price: 395.0, daysAgo: 110 },
  { symbol: "NVDA",  type: "BUY"  as const, quantity: 8,  price: 720.5, daysAgo: 90 },
  { symbol: "GOOGL", type: "BUY"  as const, quantity: 20, price: 152.8, daysAgo: 80 },
  { symbol: "META",  type: "BUY"  as const, quantity: 12, price: 450.2, daysAgo: 70 },
  { symbol: "AMZN",  type: "BUY"  as const, quantity: 15, price: 172.0, daysAgo: 65 },
  { symbol: "JPM",   type: "BUY"  as const, quantity: 22, price: 182.4, daysAgo: 55 },
  { symbol: "V",     type: "BUY"  as const, quantity: 14, price: 265.0, daysAgo: 45 },
  { symbol: "AAPL",  type: "SELL" as const, quantity: 5,  price: 188.0, daysAgo: 20 },
];

const WATCHLIST_SYMBOLS = ["TSLA", "AMD", "NFLX", "AVGO"];

async function main() {
  console.log("[seed] dev user");
  await prisma.user.upsert({
    where: { id: DEV_USER_ID },
    create: {
      id: DEV_USER_ID,
      email: "dev@portfolio.local",
      emailNormalized: "dev@portfolio.local",
      emailVerified: new Date(),
      status: "ACTIVE",
      name: "Dev User",
    },
    update: {},
  });

  console.log("[seed] exchanges");
  for (const ex of EXCHANGES) {
    await prisma.exchange.upsert({ where: { code: ex.code }, create: ex, update: ex });
  }

  console.log("[seed] sectors + industries");
  for (const s of SECTORS) {
    await prisma.sector.upsert({ where: { code: s.code }, create: s, update: s });
  }
  for (const i of INDUSTRIES) {
    await prisma.industry.upsert({ where: { code: i.code }, create: i, update: i });
  }

  console.log("[seed] assets + stocks + quotes");
  // Build a symbol -> assetId map for downstream relations
  const symbolToAssetId = new Map<string, string>();

  for (const s of STOCKS) {
    const existing = await prisma.asset.findUnique({
      where: { symbol_exchangeCode: { symbol: s.symbol, exchangeCode: s.exchangeCode } },
    });

    let asset;
    if (existing) {
      asset = await prisma.asset.update({
        where: { id: existing.id },
        data: {
          name: s.name,
          searchText: `${s.symbol} ${s.name}`.toLowerCase(),
          currency: "USD",
        },
      });
    } else {
      asset = await prisma.asset.create({
        data: {
          symbol: s.symbol,
          type: "STOCK",
          name: s.name,
          exchangeCode: s.exchangeCode,
          currency: "USD",
          searchText: `${s.symbol} ${s.name}`.toLowerCase(),
        },
      });
    }
    symbolToAssetId.set(s.symbol, asset.id);

    await prisma.stock.upsert({
      where: { assetId: asset.id },
      create: {
        assetId: asset.id,
        sectorCode: s.sectorCode,
        industryCode: s.industryCode,
        marketCap: new Prisma.Decimal(s.marketCap),
        peRatio: new Prisma.Decimal(s.peRatio),
        dividendYield: s.dividendYield != null ? new Prisma.Decimal(s.dividendYield) : null,
        yearHigh: new Prisma.Decimal(s.yearHigh),
        yearLow: new Prisma.Decimal(s.yearLow),
        avgVolume: new Prisma.Decimal(s.avgVolume),
        founded: s.founded,
        employees: s.employees,
        website: s.website,
        description: s.description,
      },
      update: {
        sectorCode: s.sectorCode,
        industryCode: s.industryCode,
        marketCap: new Prisma.Decimal(s.marketCap),
        peRatio: new Prisma.Decimal(s.peRatio),
        dividendYield: s.dividendYield != null ? new Prisma.Decimal(s.dividendYield) : null,
        yearHigh: new Prisma.Decimal(s.yearHigh),
        yearLow: new Prisma.Decimal(s.yearLow),
        avgVolume: new Prisma.Decimal(s.avgVolume),
        founded: s.founded,
        employees: s.employees,
        website: s.website,
        description: s.description,
      },
    });

    // Seed an initial quote so the app has data before the mock provider ticks
    const previousClose = s.basePrice * (1 - (Math.random() * 0.04 - 0.02));
    const change = s.basePrice - previousClose;
    const changePercent = (change / previousClose) * 100;
    await prisma.quote.upsert({
      where: { assetId: asset.id },
      create: {
        assetId: asset.id,
        price: new Prisma.Decimal(s.basePrice),
        change: new Prisma.Decimal(change),
        changePercent: new Prisma.Decimal(changePercent),
        volume: new Prisma.Decimal(Math.floor(s.avgVolume * 0.5)),
        previousClose: new Prisma.Decimal(previousClose),
        dayHigh: new Prisma.Decimal(s.basePrice * 1.01),
        dayLow: new Prisma.Decimal(s.basePrice * 0.99),
        timestamp: new Date(),
      },
      update: {
        price: new Prisma.Decimal(s.basePrice),
        previousClose: new Prisma.Decimal(previousClose),
        timestamp: new Date(),
      },
    });
  }

  // Sample portfolio with transactions
  console.log("[seed] sample portfolio");
  const existingPortfolio = await prisma.portfolio.findFirst({
    where: { userId: DEV_USER_ID, name: "Growth Portfolio" },
  });

  if (existingPortfolio) {
    console.log("[seed] sample portfolio already exists — skipping transaction seed");
  } else {
    const portfolio = await prisma.portfolio.create({
      data: {
        userId: DEV_USER_ID,
        name: "Growth Portfolio",
        description: "Mega-cap tech with select industrials",
        baseCurrency: "USD",
        isPrimary: true,
      },
    });

    // Insert transactions chronologically (oldest first) so holdings materialize correctly
    const sortedTxs = [...TRANSACTIONS].sort((a, b) => b.daysAgo - a.daysAgo);
    for (const t of sortedTxs) {
      const assetId = symbolToAssetId.get(t.symbol);
      if (!assetId) continue;
      const executedAt = new Date();
      executedAt.setDate(executedAt.getDate() - t.daysAgo);

      await prisma.transaction.create({
        data: {
          portfolioId: portfolio.id,
          assetId,
          type: t.type,
          quantity: new Prisma.Decimal(t.quantity),
          price: new Prisma.Decimal(t.price),
          fees: new Prisma.Decimal(0),
          currency: "USD",
          executedAt,
        },
      });
    }

    // Materialize Holdings by replaying transactions
    console.log("[seed] materializing holdings");
    const allTxs = await prisma.transaction.findMany({
      where: { portfolioId: portfolio.id },
      orderBy: { executedAt: "asc" },
    });

    type Agg = {
      quantity: number;
      totalCost: number;
      realized: number;
      firstAcquiredAt: Date;
      lastTransactionAt: Date;
    };
    const byAsset = new Map<string, Agg>();

    for (const tx of allTxs) {
      const qty = Number(tx.quantity);
      const px = Number(tx.price);
      const fees = Number(tx.fees);
      const agg = byAsset.get(tx.assetId) ?? {
        quantity: 0,
        totalCost: 0,
        realized: 0,
        firstAcquiredAt: tx.executedAt,
        lastTransactionAt: tx.executedAt,
      };

      if (tx.type === "BUY" || tx.type === "TRANSFER_IN") {
        agg.quantity += qty;
        agg.totalCost += qty * px + fees;
        if (tx.executedAt < agg.firstAcquiredAt) agg.firstAcquiredAt = tx.executedAt;
      } else if (tx.type === "SELL" || tx.type === "TRANSFER_OUT") {
        const avg = agg.quantity > 0 ? agg.totalCost / agg.quantity : 0;
        const costRemoved = qty * avg;
        const proceeds = qty * px - fees;
        agg.realized += proceeds - costRemoved;
        agg.quantity -= qty;
        agg.totalCost -= costRemoved;
        if (agg.quantity < 1e-9) {
          agg.quantity = 0;
          agg.totalCost = 0;
        }
      }
      agg.lastTransactionAt = tx.executedAt;
      byAsset.set(tx.assetId, agg);
    }

    for (const [assetId, agg] of byAsset.entries()) {
      if (agg.quantity <= 0) continue;
      const avgCost = agg.totalCost / agg.quantity;
      await prisma.holding.create({
        data: {
          portfolioId: portfolio.id,
          assetId,
          quantity: new Prisma.Decimal(agg.quantity),
          avgCostBasis: new Prisma.Decimal(avgCost),
          totalCost: new Prisma.Decimal(agg.totalCost),
          realizedPnL: new Prisma.Decimal(agg.realized),
          firstAcquiredAt: agg.firstAcquiredAt,
          lastTransactionAt: agg.lastTransactionAt,
        },
      });
    }

    console.log(`[seed] created portfolio with ${allTxs.length} txs, ${byAsset.size} holdings`);
  }

  // Watchlist
  console.log("[seed] watchlist");
  const existingWl = await prisma.watchlist.findFirst({
    where: { userId: DEV_USER_ID, name: "Tech Watch" },
  });
  if (!existingWl) {
    const wl = await prisma.watchlist.create({
      data: { userId: DEV_USER_ID, name: "Tech Watch" },
    });
    for (const sym of WATCHLIST_SYMBOLS) {
      const assetId = symbolToAssetId.get(sym);
      if (!assetId) continue;
      await prisma.watchlistItem.create({
        data: { watchlistId: wl.id, assetId },
      });
    }
    console.log(`[seed] created watchlist with ${WATCHLIST_SYMBOLS.length} items`);
  } else {
    console.log("[seed] watchlist already exists");
  }
}

main()
  .then(async () => { await prisma.$disconnect(); })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
