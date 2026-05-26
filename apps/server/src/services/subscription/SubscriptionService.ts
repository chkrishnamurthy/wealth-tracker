// Subscription service. Manages per-connection symbol subscriptions for realtime updates.
// Tracks the union of all subscribed symbols across pods for efficient provider subscription.

import { EventBus } from "../../platform/pubsub/EventBus.js";
import { Logger } from "../../platform/logging/logger.js";

export interface SubscriptionManager {
  subscribe(connectionId: string, symbols: Set<string>): Promise<void>;
  unsubscribe(connectionId: string, symbols: Set<string>): Promise<void>;
  getActiveSymbols(): Set<string>;
}

export class SubscriptionService implements SubscriptionManager {
  private connectionSymbols = new Map<string, Set<string>>();
  private symbolConnections = new Map<string, Set<string>>();

  constructor(
    private eventBus: EventBus,
    private logger: Logger,
  ) {}

  async subscribe(connectionId: string, symbols: Set<string>): Promise<void> {
    // Track this connection's subscriptions
    if (!this.connectionSymbols.has(connectionId)) {
      this.connectionSymbols.set(connectionId, new Set());
    }

    const prevSymbols = this.connectionSymbols.get(connectionId)!;
    const added = Array.from(symbols).filter((s) => !prevSymbols.has(s));

    // Update mappings
    for (const symbol of added) {
      if (!this.symbolConnections.has(symbol)) {
        this.symbolConnections.set(symbol, new Set());
      }
      this.symbolConnections.get(symbol)!.add(connectionId);
    }

    this.connectionSymbols.set(connectionId, new Set(symbols));

    if (added.length > 0) {
      this.logger.debug("Subscribed to symbols", {
        connectionId,
        symbols: added,
      });

      // Notify workers: these symbols now have active subscribers
      await this.eventBus.publish("subscription.changed", {
        action: "subscribed",
        symbols: added,
        totalActive: this.getActiveSymbols().size,
      });
    }
  }

  async unsubscribe(connectionId: string, symbols: Set<string>): Promise<void> {
    const prevSymbols = this.connectionSymbols.get(connectionId);
    if (!prevSymbols) return;

    const removed = Array.from(symbols).filter((s) => prevSymbols.has(s));

    for (const symbol of removed) {
      const conns = this.symbolConnections.get(symbol);
      if (conns) {
        conns.delete(connectionId);
        if (conns.size === 0) {
          this.symbolConnections.delete(symbol);
        }
      }
    }

    if (removed.length > 0) {
      this.logger.debug("Unsubscribed from symbols", {
        connectionId,
        symbols: removed,
      });

      await this.eventBus.publish("subscription.changed", {
        action: "unsubscribed",
        symbols: removed,
        totalActive: this.getActiveSymbols().size,
      });
    }

    if (prevSymbols.size === 0) {
      this.connectionSymbols.delete(connectionId);
    }
  }

  getActiveSymbols(): Set<string> {
    return new Set(this.symbolConnections.keys());
  }

  getSubscribers(symbol: string): Set<string> {
    return this.symbolConnections.get(symbol) ?? new Set();
  }

  removeConnection(connectionId: string): void {
    const symbols = this.connectionSymbols.get(connectionId);
    if (symbols) {
      for (const symbol of symbols) {
        const conns = this.symbolConnections.get(symbol);
        if (conns) {
          conns.delete(connectionId);
          if (conns.size === 0) {
            this.symbolConnections.delete(symbol);
          }
        }
      }
    }
    this.connectionSymbols.delete(connectionId);
  }
}
