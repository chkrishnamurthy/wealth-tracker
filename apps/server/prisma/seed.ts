import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEV_USER_ID = "dev-user";

const STOCKS = [
  { symbol: "AAPL", name: "Apple Inc.", exchange: "NASDAQ", sector: "TECHNOLOGY", marketCap: 3_010_000_000_000, peRatio: 32.4 },
  { symbol: "MSFT", name: "Microsoft Corp.", exchange: "NASDAQ", sector: "TECHNOLOGY", marketCap: 3_220_000_000_000, peRatio: 36.1 },
  { symbol: "GOOGL", name: "Alphabet Inc.", exchange: "NASDAQ", sector: "COMMUNICATION", marketCap: 2_200_000_000_000, peRatio: 26.5 },
  { symbol: "AMZN", name: "Amazon.com Inc.", exchange: "NASDAQ", sector: "CONSUMER", marketCap: 1_950_000_000_000, peRatio: 48.2 },
  { symbol: "NVDA", name: "NVIDIA Corp.", exchange: "NASDAQ", sector: "TECHNOLOGY", marketCap: 2_160_000_000_000, peRatio: 62.0 },
  { symbol: "META", name: "Meta Platforms Inc.", exchange: "NASDAQ", sector: "COMMUNICATION", marketCap: 1_290_000_000_000, peRatio: 28.7 },
  { symbol: "TSLA", name: "Tesla Inc.", exchange: "NASDAQ", sector: "CONSUMER", marketCap: 783_000_000_000, peRatio: 71.5 },
  { symbol: "AVGO", name: "Broadcom Inc.", exchange: "NASDAQ", sector: "TECHNOLOGY", marketCap: 754_000_000_000, peRatio: 49.2 },
  { symbol: "AMD", name: "Advanced Micro Devices", exchange: "NASDAQ", sector: "TECHNOLOGY", marketCap: 257_000_000_000, peRatio: 196.0 },
  { symbol: "NFLX", name: "Netflix Inc.", exchange: "NASDAQ", sector: "COMMUNICATION", marketCap: 294_000_000_000, peRatio: 42.8 },
  { symbol: "JPM", name: "JPMorgan Chase & Co.", exchange: "NYSE", sector: "FINANCIALS", marketCap: 569_000_000_000, peRatio: 12.3 },
  { symbol: "V", name: "Visa Inc.", exchange: "NYSE", sector: "FINANCIALS", marketCap: 583_000_000_000, peRatio: 31.2 },
  { symbol: "MA", name: "Mastercard Inc.", exchange: "NYSE", sector: "FINANCIALS", marketCap: 442_000_000_000, peRatio: 38.6 },
  { symbol: "WMT", name: "Walmart Inc.", exchange: "NYSE", sector: "CONSUMER", marketCap: 644_000_000_000, peRatio: 30.1 },
  { symbol: "XOM", name: "Exxon Mobil Corp.", exchange: "NYSE", sector: "ENERGY", marketCap: 469_000_000_000, peRatio: 13.4 },
  { symbol: "CVX", name: "Chevron Corp.", exchange: "NYSE", sector: "ENERGY", marketCap: 293_000_000_000, peRatio: 14.8 },
  { symbol: "PG", name: "Procter & Gamble Co.", exchange: "NYSE", sector: "CONSUMER", marketCap: 392_000_000_000, peRatio: 28.0 },
  { symbol: "KO", name: "Coca-Cola Co.", exchange: "NYSE", sector: "CONSUMER", marketCap: 269_000_000_000, peRatio: 26.5 },
  { symbol: "PEP", name: "PepsiCo Inc.", exchange: "NASDAQ", sector: "CONSUMER", marketCap: 230_000_000_000, peRatio: 25.4 },
  { symbol: "DIS", name: "Walt Disney Co.", exchange: "NYSE", sector: "COMMUNICATION", marketCap: 173_000_000_000, peRatio: 38.9 },
];

async function main() {
  await prisma.user.upsert({
    where: { id: DEV_USER_ID },
    create: { id: DEV_USER_ID, email: "dev@portfolio.local", name: "Dev User" },
    update: {},
  });

  for (const s of STOCKS) {
    await prisma.stock.upsert({
      where: { symbol: s.symbol },
      create: s,
      update: s,
    });
  }

  const existing = await prisma.portfolio.findFirst({
    where: { userId: DEV_USER_ID, name: "Growth Portfolio" },
  });
  if (existing) {
    // eslint-disable-next-line no-console
    console.log("[seed] sample portfolio already exists — skipping");
  } else {
    const portfolio = await prisma.portfolio.create({
      data: {
        userId: DEV_USER_ID,
        name: "Growth Portfolio",
        description: "Mega-cap tech with select industrials",
        currency: "USD",
      },
    });

    const transactions = [
      { symbol: "AAPL", type: "BUY", quantity: 25, price: 165.4, daysAgo: 120 },
      { symbol: "AAPL", type: "BUY", quantity: 10, price: 178.2, daysAgo: 60 },
      { symbol: "MSFT", type: "BUY", quantity: 18, price: 395.0, daysAgo: 110 },
      { symbol: "NVDA", type: "BUY", quantity: 8, price: 720.5, daysAgo: 90 },
      { symbol: "GOOGL", type: "BUY", quantity: 20, price: 152.8, daysAgo: 80 },
      { symbol: "META", type: "BUY", quantity: 12, price: 450.2, daysAgo: 70 },
      { symbol: "AMZN", type: "BUY", quantity: 15, price: 172.0, daysAgo: 65 },
      { symbol: "JPM", type: "BUY", quantity: 22, price: 182.4, daysAgo: 55 },
      { symbol: "V", type: "BUY", quantity: 14, price: 265.0, daysAgo: 45 },
      { symbol: "AAPL", type: "SELL", quantity: 5, price: 188.0, daysAgo: 20 },
    ];

    for (const t of transactions) {
      const date = new Date();
      date.setDate(date.getDate() - t.daysAgo);
      await prisma.transaction.create({
        data: {
          portfolioId: portfolio.id,
          symbol: t.symbol,
          type: t.type,
          quantity: t.quantity,
          price: t.price,
          fees: 0,
          executedAt: date,
        },
      });
    }

    const watchlist = await prisma.watchlist.create({
      data: { userId: DEV_USER_ID, name: "Tech Watch" },
    });
    for (const symbol of ["TSLA", "AMD", "NFLX", "AVGO"]) {
      await prisma.watchlistItem.create({
        data: { watchlistId: watchlist.id, symbol },
      });
    }
    // eslint-disable-next-line no-console
    console.log("[seed] created sample portfolio + watchlist");
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
