// Portfolio service. Orchestrates portfolio operations: CRUD, analytics, events.

import type { PrismaClient } from "@prisma/client";
import { EventBus } from "../../platform/pubsub/EventBus.js";
import { Logger } from "../../platform/logging/logger.js";
import type { AnalyticsService } from "../analytics/AnalyticsService.js";

export class PortfolioService {
  constructor(
    private prisma: PrismaClient,
    private eventBus: EventBus,
    private analytics: AnalyticsService,
    private logger: Logger,
  ) {}

  async getPortfolio(portfolioId: string, userId: string) {
    const portfolio = await this.prisma.portfolio.findFirst({
      where: { id: portfolioId, userId, deletedAt: null },
    });
    return portfolio;
  }

  async listPortfolios(userId: string) {
    return this.prisma.portfolio.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: "asc" },
    });
  }

  async createPortfolio(userId: string, name: string, description?: string) {
    const portfolio = await this.prisma.portfolio.create({
      data: {
        userId,
        name,
        description,
      },
    });

    await this.eventBus.publish("portfolio.created", {
      portfolioId: portfolio.id,
      userId,
      timestamp: Date.now(),
    });

    return portfolio;
  }

  async deletePortfolio(portfolioId: string, userId: string) {
    const portfolio = await this.getPortfolio(portfolioId, userId);
    if (!portfolio) return false;

    await this.prisma.portfolio.update({
      where: { id: portfolioId },
      data: { deletedAt: new Date() },
    });

    await this.eventBus.publish("portfolio.deleted", {
      portfolioId,
      userId,
      timestamp: Date.now(),
    });

    return true;
  }

  async addTransaction(
    portfolioId: string,
    userId: string,
    assetId: string,
    type: "BUY" | "SELL",
    quantity: number,
    price: number,
    fees?: number,
    executedAt?: Date,
  ) {
    // Verify ownership
    const portfolio = await this.getPortfolio(portfolioId, userId);
    if (!portfolio) throw new Error("Portfolio not found");

    const tx = await this.prisma.transaction.create({
      data: {
        portfolioId,
        assetId,
        type,
        quantity: quantity,
        price,
        fees: fees ?? 0,
        currency: portfolio.baseCurrency,
        executedAt: executedAt ?? new Date(),
      },
    });

    // Trigger analytics recalc
    await this.analytics.invalidatePortfolioMetrics(portfolioId);

    await this.eventBus.publish("portfolio.transaction.created", {
      portfolioId,
      transactionId: tx.id,
      assetId,
      type,
      quantity,
      price,
      timestamp: Date.now(),
    });

    return tx;
  }

  async deleteTransaction(transactionId: string, userId: string) {
    const tx = await this.prisma.transaction.findFirst({
      where: {
        id: transactionId,
        portfolio: { userId },
      },
    });

    if (!tx) return false;

    await this.prisma.transaction.update({
      where: { id: transactionId },
      data: { deletedAt: new Date() },
    });

    await this.analytics.invalidatePortfolioMetrics(tx.portfolioId);

    await this.eventBus.publish("portfolio.transaction.deleted", {
      portfolioId: tx.portfolioId,
      transactionId,
      timestamp: Date.now(),
    });

    return true;
  }
}
