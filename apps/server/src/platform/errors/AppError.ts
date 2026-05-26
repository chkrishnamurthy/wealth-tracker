// Canonical application error codes and classes.
// Errors are data, not exceptional. Use these for all expected failures.

export const ErrorCode = {
  // Auth & validation
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  INVALID_INPUT: "INVALID_INPUT",
  VALIDATION_FAILED: "VALIDATION_FAILED",

  // Resources
  NOT_FOUND: "NOT_FOUND",
  ALREADY_EXISTS: "ALREADY_EXISTS",
  CONFLICT: "CONFLICT",

  // Business logic
  INSUFFICIENT_HOLDINGS: "INSUFFICIENT_HOLDINGS",
  PORTFOLIO_NOT_FOUND: "PORTFOLIO_NOT_FOUND",
  INSTRUMENT_NOT_FOUND: "INSTRUMENT_NOT_FOUND",
  PRICE_UNAVAILABLE: "PRICE_UNAVAILABLE",

  // Rate limiting & quotas
  RATE_LIMITED: "RATE_LIMITED",
  QUOTA_EXCEEDED: "QUOTA_EXCEEDED",

  // External service failures
  PROVIDER_ERROR: "PROVIDER_ERROR",
  PROVIDER_UNAVAILABLE: "PROVIDER_UNAVAILABLE",
  EXTERNAL_SERVICE_ERROR: "EXTERNAL_SERVICE_ERROR",

  // System
  INTERNAL_ERROR: "INTERNAL_ERROR",
  TIMEOUT: "TIMEOUT",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
} as const;

export type ErrorCodeType = (typeof ErrorCode)[keyof typeof ErrorCode];

export class AppError extends Error {
  constructor(
    readonly code: ErrorCodeType,
    message: string,
    readonly status: number = 400,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
    Object.setPrototypeOf(this, AppError.prototype);
  }

  toJSON() {
    return {
      code: this.code,
      message: this.message,
      details: this.details,
    };
  }
}

// Factory helpers for common patterns.

export class ValidationError extends AppError {
  constructor(message: string, fields?: Record<string, string>) {
    super(ErrorCode.VALIDATION_FAILED, message, 400, { fields });
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    super(
      ErrorCode.NOT_FOUND,
      `${resource}${id ? ` ${id}` : ""} not found`,
      404,
    );
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Unauthorized") {
    super(ErrorCode.UNAUTHORIZED, message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Forbidden") {
    super(ErrorCode.FORBIDDEN, message, 403);
  }
}

export class RateLimitedError extends AppError {
  constructor(retryAfterSec: number) {
    super(
      ErrorCode.RATE_LIMITED,
      `Rate limited. Retry after ${retryAfterSec}s`,
      429,
      { retryAfterSec },
    );
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(ErrorCode.CONFLICT, message, 409);
  }
}

export class ProviderError extends AppError {
  constructor(provider: string, message: string) {
    super(
      ErrorCode.PROVIDER_ERROR,
      `${provider}: ${message}`,
      503,
      { provider },
    );
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}
