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
