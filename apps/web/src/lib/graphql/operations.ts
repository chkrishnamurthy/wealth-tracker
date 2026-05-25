import { gql } from "@apollo/client";

export const PORTFOLIOS_QUERY = gql`
  query Portfolios {
    portfolios {
      id
      name
      description
      currency
      summary {
        totalValue
        totalInvested
        totalPnL
        totalPnLPercent
        dayPnL
        dayPnLPercent
        holdingsCount
      }
    }
  }
`;

export const PORTFOLIO_QUERY = gql`
  query Portfolio($id: ID!) {
    portfolio(id: $id) {
      id
      name
      description
      currency
      createdAt
      summary {
        totalValue
        totalInvested
        totalPnL
        totalPnLPercent
        dayPnL
        dayPnLPercent
        holdingsCount
      }
      holdings {
        symbol
        quantity
        avgCostBasis
        invested
        currentValue
        unrealizedPnL
        unrealizedPnLPercent
        dayChange
        dayChangePercent
        allocationPercent
        stock {
          symbol
          name
          exchange
          sector
          logoUrl
        }
      }
      sectorAllocation {
        sector
        value
        percent
      }
      transactions {
        id
        symbol
        type
        quantity
        price
        fees
        executedAt
        stock {
          name
          sector
        }
      }
    }
  }
`;

export const WATCHLISTS_QUERY = gql`
  query Watchlists {
    watchlists {
      id
      name
      items {
        symbol
        name
        exchange
        sector
        logoUrl
        quote {
          symbol
          price
          change
          changePercent
        }
      }
    }
  }
`;

export const MARKET_INDICES_QUERY = gql`
  query MarketIndices {
    marketIndices {
      symbol
      name
      value
      change
      changePercent
    }
  }
`;

export const STOCK_DETAIL_QUERY = gql`
  query StockDetail($symbol: ID!, $range: ChartRange!) {
    stock(symbol: $symbol) {
      symbol
      name
      exchange
      sector
      marketCap
      peRatio
      dividendYield
      yearHigh
      yearLow
      avgVolume
      founded
      employees
      website
      description
      quote {
        symbol
        price
        change
        changePercent
        previousClose
        dayHigh
        dayLow
        volume
      }
      history(range: $range) {
        time
        value
      }
      peers {
        symbol
        name
        quote {
          price
          changePercent
        }
      }
    }
  }
`;

export const TOP_MOVERS_QUERY = gql`
  query TopMovers($limit: Int) {
    topMovers(limit: $limit) {
      symbol
      name
      sector
      quote {
        price
        changePercent
      }
    }
  }
`;

export const QUOTE_UPDATED_SUBSCRIPTION = gql`
  subscription QuoteUpdated($symbols: [ID!]!) {
    quoteUpdated(symbols: $symbols) {
      symbol
      price
      change
      changePercent
      volume
      timestamp
    }
  }
`;

export const ADD_TRANSACTION = gql`
  mutation AddTransaction($input: AddTransactionInput!) {
    addTransaction(input: $input) {
      id
      symbol
      type
      quantity
      price
      executedAt
    }
  }
`;

export const CREATE_PORTFOLIO = gql`
  mutation CreatePortfolio($input: CreatePortfolioInput!) {
    createPortfolio(input: $input) {
      id
      name
      summary {
        totalValue
        totalPnL
        holdingsCount
      }
    }
  }
`;
