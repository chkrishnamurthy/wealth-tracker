// Event bus abstraction for domain events.
// Decouples modules via publish/subscribe. Implementable via Redis, Kafka, or in-memory.

export type EventPayload = Record<string, unknown>;

export interface EventBus {
  publish(channel: string, payload: EventPayload): Promise<void>;
  subscribe(channel: string, handler: (payload: EventPayload) => Promise<void>): () => Promise<void>;
  subscribePattern(pattern: string, handler: (channel: string, payload: EventPayload) => Promise<void>): () => Promise<void>;
}

// In-memory event bus. Zero dependencies, suitable for dev/testing.
export class MemoryEventBus implements EventBus {
  private handlers = new Map<string, Set<(payload: EventPayload) => Promise<void>>>();

  async publish(channel: string, payload: EventPayload): Promise<void> {
    const set = this.handlers.get(channel);
    if (!set) return;
    await Promise.all(Array.from(set).map((h) => h(payload).catch(() => {})));
  }

  subscribe(channel: string, handler: (payload: EventPayload) => Promise<void>) {
    if (!this.handlers.has(channel)) {
      this.handlers.set(channel, new Set());
    }
    this.handlers.get(channel)!.add(handler);
    return async () => {
      this.handlers.get(channel)?.delete(handler);
    };
  }

  subscribePattern(_pattern: string, _handler: (channel: string, payload: EventPayload) => Promise<void>) {
    // Pattern matching not implemented in memory bus. In production, use Redis.
    return async () => {};
  }
}

export async function createEventBus(_redisUrl?: string): Promise<EventBus> {
  return new MemoryEventBus();
}
