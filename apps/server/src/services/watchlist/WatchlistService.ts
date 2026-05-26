// Watchlist service. Manages watchlist CRUD and item operations.

import type { PrismaClient } from "@prisma/client";
import { EventBus } from "../../platform/pubsub/EventBus.js";

export class WatchlistService {
  constructor(
    private prisma: PrismaClient,
    private eventBus: EventBus,
  ) {}

  async getWatchlist(watchlistId: string, userId: string) {
    return this.prisma.watchlist.findFirst({
      where: { id: watchlistId, userId, deletedAt: null },
    });
  }

  async listWatchlists(userId: string) {
    return this.prisma.watchlist.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: "asc" },
    });
  }

  async createWatchlist(userId: string, name: string) {
    const wl = await this.prisma.watchlist.create({
      data: { userId, name },
    });

    await this.eventBus.publish("watchlist.created", {
      watchlistId: wl.id,
      userId,
      name,
      timestamp: Date.now(),
    });

    return wl;
  }

  async addItem(watchlistId: string, userId: string, assetId: string) {
    const wl = await this.getWatchlist(watchlistId, userId);
    if (!wl) throw new Error("Watchlist not found");

    const item = await this.prisma.watchlistItem.upsert({
      where: { watchlistId_assetId: { watchlistId, assetId } },
      create: { watchlistId, assetId },
      update: {},
    });

    await this.eventBus.publish("watchlist.item.added", {
      watchlistId,
      assetId,
      timestamp: Date.now(),
    });

    return item;
  }

  async removeItem(watchlistId: string, userId: string, assetId: string) {
    const wl = await this.getWatchlist(watchlistId, userId);
    if (!wl) return false;

    await this.prisma.watchlistItem.deleteMany({
      where: { watchlistId, assetId },
    });

    await this.eventBus.publish("watchlist.item.removed", {
      watchlistId,
      assetId,
      timestamp: Date.now(),
    });

    return true;
  }

  async deleteWatchlist(watchlistId: string, userId: string) {
    const wl = await this.getWatchlist(watchlistId, userId);
    if (!wl) return false;

    await this.prisma.watchlist.update({
      where: { id: watchlistId },
      data: { deletedAt: new Date() },
    });

    return true;
  }
}
