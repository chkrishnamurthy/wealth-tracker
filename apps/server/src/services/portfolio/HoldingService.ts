import { Prisma, type PrismaClient } from "@prisma/client";

// Recomputes the materialized Holding row for one (portfolio, asset) by
// replaying every non-deleted transaction for that pair. Synchronous for the
// dev scope; in production this would be triggered via OutboxEvent + worker.
export class HoldingService {
  constructor(private readonly prisma: PrismaClient) {}

  async rebuildHolding(portfolioId: string, assetId: string): Promise<void> {
    const txs = await this.prisma.transaction.findMany({
      where: { portfolioId, assetId, deletedAt: null },
      orderBy: { executedAt: "asc" },
    });

    let quantity = 0;
    let totalCost = 0;
    let realized = 0;
    let firstAcquiredAt: Date | null = null;
    let lastTransactionAt: Date | null = null;

    for (const tx of txs) {
      const qty = Number(tx.quantity);
      const px = Number(tx.price);
      const fees = Number(tx.fees);

      if (tx.type === "BUY" || tx.type === "TRANSFER_IN") {
        quantity += qty;
        totalCost += qty * px + fees;
        if (!firstAcquiredAt) firstAcquiredAt = tx.executedAt;
      } else if (tx.type === "SELL" || tx.type === "TRANSFER_OUT") {
        const avg = quantity > 0 ? totalCost / quantity : 0;
        const costRemoved = qty * avg;
        const proceeds = qty * px - fees;
        realized += proceeds - costRemoved;
        quantity -= qty;
        totalCost -= costRemoved;
        if (quantity < 1e-9) {
          quantity = 0;
          totalCost = 0;
        }
      }
      lastTransactionAt = tx.executedAt;
    }

    // No remaining quantity → delete the materialized row entirely.
    if (quantity <= 0) {
      await this.prisma.holding.deleteMany({ where: { portfolioId, assetId } });
      return;
    }

    const avgCost = totalCost / quantity;
    await this.prisma.holding.upsert({
      where: { portfolioId_assetId: { portfolioId, assetId } },
      create: {
        portfolioId,
        assetId,
        quantity: new Prisma.Decimal(quantity),
        avgCostBasis: new Prisma.Decimal(avgCost),
        totalCost: new Prisma.Decimal(totalCost),
        realizedPnL: new Prisma.Decimal(realized),
        firstAcquiredAt: firstAcquiredAt ?? new Date(),
        lastTransactionAt: lastTransactionAt ?? new Date(),
      },
      update: {
        quantity: new Prisma.Decimal(quantity),
        avgCostBasis: new Prisma.Decimal(avgCost),
        totalCost: new Prisma.Decimal(totalCost),
        realizedPnL: new Prisma.Decimal(realized),
        lastTransactionAt: lastTransactionAt ?? new Date(),
      },
    });
  }
}
