// Retry utilities with exponential backoff and jitter.

export interface RetryOptions {
  maxAttempts: number;
  delayMs: number;
  maxDelayMs?: number;
  backoffMultiplier?: number;
  jitterFraction?: number; // 0.0–1.0 randomness added
  onRetry?: (attempt: number, delay: number, err: Error) => void;
}

export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  opts: RetryOptions,
): Promise<T> {
  let lastErr: Error | null = null;
  const backoff = opts.backoffMultiplier ?? 2;
  const maxDelay = opts.maxDelayMs ?? 30000;
  const jitter = opts.jitterFraction ?? 0.1;

  for (let attempt = 0; attempt < opts.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));

      if (attempt === opts.maxAttempts - 1) {
        throw lastErr;
      }

      let delayMs = opts.delayMs * Math.pow(backoff, attempt);
      delayMs = Math.min(delayMs, maxDelay);
      const jitterMs = delayMs * jitter * Math.random();
      const totalDelayMs = delayMs + jitterMs;

      opts.onRetry?.(attempt + 1, totalDelayMs, lastErr);

      await new Promise((resolve) => setTimeout(resolve, totalDelayMs));
    }
  }

  throw lastErr ?? new Error("Retry failed");
}

// Predicate to determine if an error is retryable.
export function isRetryableError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if ("code" in err) {
    const code = (err as Record<string, unknown>).code;
    return code === "ECONNRESET" || code === "ETIMEDOUT" || code === "ENOTFOUND";
  }
  if ("status" in err) {
    const status = (err as Record<string, unknown>).status;
    // Retry on 429, 502, 503, 504
    return status === 429 || status === 502 || status === 503 || status === 504;
  }
  return false;
}
