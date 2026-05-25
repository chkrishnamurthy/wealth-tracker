export const typeDefs = /* GraphQL */ `
  scalar DateTime

  enum TransactionType {
    BUY
    SELL
    DIVIDEND
    SPLIT
  }

  enum Sector {
    TECHNOLOGY
    FINANCIALS
    HEALTHCARE
    CONSUMER
    ENERGY
    INDUSTRIALS
    UTILITIES
    MATERIALS
    REAL_ESTATE
    COMMUNICATION
  }

  type Stock {
    symbol: ID!
    name: String!
    exchange: String!
    sector: Sector!
    logoUrl: String
    marketCap: Float
    peRatio: Float
    dividendYield: Float
    yearHigh: Float
    yearLow: Float
    avgVolume: Float
    founded: Int
    employees: Int
    website: String
    description: String
    quote: Quote
    history(range: ChartRange!): [PricePoint!]!
    peers: [Stock!]!
  }

  type PricePoint {
    time: Float!
    value: Float!
  }

  enum ChartRange {
    DAY
    WEEK
    MONTH
    QUARTER
    YEAR
    FIVE_YEAR
    MAX
  }

  type MarketIndex {
    symbol: ID!
    name: String!
    value: Float!
    change: Float!
    changePercent: Float!
  }

  type Quote {
    symbol: ID!
    price: Float!
    change: Float!
    changePercent: Float!
    volume: Float!
    dayHigh: Float!
    dayLow: Float!
    previousClose: Float!
    timestamp: Float!
  }

  type Transaction {
    id: ID!
    portfolioId: ID!
    symbol: String!
    stock: Stock!
    type: TransactionType!
    quantity: Float!
    price: Float!
    fees: Float!
    executedAt: DateTime!
    notes: String
  }

  type Holding {
    symbol: ID!
    stock: Stock!
    quantity: Float!
    avgCostBasis: Float!
    invested: Float!
    currentValue: Float!
    unrealizedPnL: Float!
    unrealizedPnLPercent: Float!
    dayChange: Float!
    dayChangePercent: Float!
    allocationPercent: Float!
  }

  type PortfolioSummary {
    totalValue: Float!
    totalInvested: Float!
    totalPnL: Float!
    totalPnLPercent: Float!
    dayPnL: Float!
    dayPnLPercent: Float!
    holdingsCount: Int!
  }

  type SectorAllocation {
    sector: Sector!
    value: Float!
    percent: Float!
  }

  type Portfolio {
    id: ID!
    name: String!
    description: String
    currency: String!
    createdAt: DateTime!
    summary: PortfolioSummary!
    holdings: [Holding!]!
    transactions: [Transaction!]!
    sectorAllocation: [SectorAllocation!]!
  }

  type Watchlist {
    id: ID!
    name: String!
    items: [Stock!]!
  }

  input AddTransactionInput {
    portfolioId: ID!
    symbol: String!
    type: TransactionType!
    quantity: Float!
    price: Float!
    fees: Float
    executedAt: DateTime
    notes: String
  }

  input CreatePortfolioInput {
    name: String!
    description: String
    currency: String
  }

  type Query {
    me: User!
    portfolios: [Portfolio!]!
    portfolio(id: ID!): Portfolio
    watchlists: [Watchlist!]!
    watchlist(id: ID!): Watchlist
    stock(symbol: ID!): Stock
    searchStocks(query: String!, limit: Int): [Stock!]!
    quote(symbol: ID!): Quote
    quotes(symbols: [ID!]!): [Quote!]!
    topMovers(limit: Int): [Stock!]!
    marketIndices: [MarketIndex!]!
  }

  type User {
    id: ID!
    email: String!
    name: String
  }

  type Mutation {
    createPortfolio(input: CreatePortfolioInput!): Portfolio!
    deletePortfolio(id: ID!): Boolean!
    addTransaction(input: AddTransactionInput!): Transaction!
    deleteTransaction(id: ID!): Boolean!
    createWatchlist(name: String!): Watchlist!
    addToWatchlist(watchlistId: ID!, symbol: String!): Watchlist!
    removeFromWatchlist(watchlistId: ID!, symbol: String!): Watchlist!
  }

  type Subscription {
    quoteUpdated(symbols: [ID!]!): Quote!
  }
`;
