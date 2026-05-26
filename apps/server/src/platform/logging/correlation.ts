import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

// Per-request correlation context. Anything stamped here flows into log lines,
// metrics labels, and trace spans without manual plumbing.

export interface CorrelationContext {
  correlationId: string;
  userId?: string;
  operationName?: string;
  startedAt: number;
}

const storage = new AsyncLocalStorage<CorrelationContext>();

export function runWithCorrelation<T>(
  ctx: Partial<CorrelationContext> & { correlationId?: string },
  fn: () => T,
): T {
  const full: CorrelationContext = {
    correlationId: ctx.correlationId ?? randomUUID(),
    userId: ctx.userId,
    operationName: ctx.operationName,
    startedAt: Date.now(),
  };
  return storage.run(full, fn);
}

export function currentCorrelation(): CorrelationContext | undefined {
  return storage.getStore();
}

export function newCorrelationId(): string {
  return randomUUID();
}
