// Worker handlers for background jobs.
// Queue-agnostic: can be run via BullMQ, in-memory queue, or cron scheduler.

import type { PrismaClient } from "@prisma/client";
import type { Job } from "../platform/queue/Queue.js";
import type { Logger } from "../platform/logging/logger.js";
import type { AnalyticsService } from "../services/analytics/AnalyticsService.js";

export function createWorkerHandlers(
  prisma: PrismaClient,
  analytics: AnalyticsService,
  logger: Logger,
) {
  return {
    // Recalculate analytics metrics for a portfolio after transactions
    "portfolio.analytics.recalc": async (
      job: Job<{ portfolioId: string }>,
    ) => {
      const { portfolioId } = job.payload;
      try {
        logger.info("Recalculating portfolio metrics", { portfolioId });
        await analytics.getPortfolioMetrics(portfolioId, 1);
        logger.info("Portfolio metrics recalculated", { portfolioId });
      } catch (err) {
        logger.error("Failed to recalculate portfolio metrics", {
          portfolioId,
          err,
        });
        throw err;
      }
    },

    // Create daily snapshot of portfolio state for history/reporting
    "portfolio.snapshot.daily": async (
      job: Job<{ portfolioId: string }>,
    ) => {
      const { portfolioId } = job.payload;
      try {
        logger.info("Creating portfolio snapshot", { portfolioId });

        const portfolio = await prisma.portfolio.findUnique({
          where: { id: portfolioId },
        });
        if (!portfolio) return;

        // Create snapshot record
        const metrics = await analytics.getPortfolioMetrics(portfolioId, 1);
        if (!metrics) return;

        await prisma.portfolioSnapshot.create({
          data: {
            portfolioId,
            period: "DAILY",
            snapshotAt: new Date(),
            totalValue: metrics.totalValue,
            totalCost: metrics.totalCost,
            unrealizedPnL: metrics.unrealizedPnL,
            realizedPnL: metrics.realizedPnL,
            dayPnL: metrics.dayPnL,
            holdingsCount: metrics.holdingsCount,
          },
        });

        logger.info("Portfolio snapshot created", { portfolioId });
      } catch (err) {
        logger.error("Failed to create portfolio snapshot", {
          portfolioId,
          err,
        });
        throw err;
      }
    },

    // Evaluate price-based alerts
    "alert.evaluate": async (job: Job<{ symbol: string; price: number }>) => {
      const { symbol, price } = job.payload;
      try {
        logger.debug("Evaluating alerts", { symbol, price });

        const alerts = await prisma.alert.findMany({
          where: {
            asset: { symbol },
            state: "ACTIVE",
            deletedAt: null,
          },
          include: { asset: true, user: true },
        });

        for (const alert of alerts) {
          const threshold = Number(alert.threshold);
          let triggered = false;

          if (alert.type === "PRICE_ABOVE" && price >= threshold) {
            triggered = true;
          } else if (alert.type === "PRICE_BELOW" && price <= threshold) {
            triggered = true;
          }

          if (triggered) {
            const lastTriggered = alert.lastTriggeredAt?.getTime() ?? 0;
            const cooldownMs = alert.cooldownMinutes * 60 * 1000;

            if (Date.now() - lastTriggered > cooldownMs) {
              // Create trigger record + notification
              await prisma.alertTrigger.create({
                data: {
                  alertId: alert.id,
                  priceAtTrigger: price,
                  triggeredAt: new Date(),
                },
              });

              await prisma.alert.update({
                where: { id: alert.id },
                data: { lastTriggeredAt: new Date(), triggerCount: alert.triggerCount + 1 },
              });

              logger.info("Alert triggered", {
                alertId: alert.id,
                userId: alert.userId,
                symbol,
                price,
              });
            }
          }
        }
      } catch (err) {
        logger.error("Failed to evaluate alerts", { symbol, err });
        throw err;
      }
    },

    // Send pending notifications
    "notification.dispatch": async (
      job: Job<{ notificationId: string }>,
    ) => {
      const { notificationId } = job.payload;
      try {
        const notif = await prisma.notification.findUnique({
          where: { id: notificationId },
        });
        if (!notif) return;

        logger.info("Dispatching notification", {
          notificationId,
          channel: notif.channel,
          userId: notif.userId,
        });

        await prisma.notification.update({
          where: { id: notificationId },
          data: { status: "SENT", sentAt: new Date() },
        });
      } catch (err) {
        logger.error("Failed to dispatch notification", { notificationId, err });
        throw err;
      }
    },
  };
}

export type WorkerHandlers = ReturnType<typeof createWorkerHandlers>;
