import type { IncomingMessage, ServerResponse } from "node:http";
import { z, type ZodTypeAny } from "zod";
import { AppError, ErrorCode, isAppError } from "../../platform/errors/AppError.js";

const MAX_BODY_BYTES = 64 * 1024;

// Read and JSON-parse the request body, capped at MAX_BODY_BYTES so a
// hostile client can't exhaust memory by sending a giant payload.
export async function readJson<T>(req: IncomingMessage, schema: z.ZodType<T>): Promise<T> {
  const buf = await new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new AppError(ErrorCode.VALIDATION_FAILED, "Request body too large", 413));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });

  let parsed: unknown;
  try {
    parsed = buf.length === 0 ? {} : JSON.parse(buf.toString("utf8"));
  } catch {
    throw new AppError(ErrorCode.VALIDATION_FAILED, "Invalid JSON body", 400);
  }
  const result = schema.safeParse(parsed);
  if (!result.success) {
    throw new AppError(
      ErrorCode.VALIDATION_FAILED,
      "Validation failed",
      400,
      { issues: result.error.issues },
    );
  }
  return result.data;
}

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const json = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(json);
}

export function sendError(res: ServerResponse, err: unknown): void {
  if (isAppError(err)) {
    if (err.code === "RATE_LIMITED" && err.details?.retryAfterSec) {
      res.setHeader("Retry-After", String(err.details.retryAfterSec));
    }
    sendJson(res, err.status, {
      error: { code: err.code, message: err.message, details: err.details ?? null },
    });
    return;
  }
  sendJson(res, 500, {
    error: { code: "INTERNAL_ERROR", message: "Internal server error" },
  });
}

export function redirect(res: ServerResponse, location: string): void {
  res.statusCode = 302;
  res.setHeader("Location", location);
  res.setHeader("Cache-Control", "no-store");
  res.end();
}

// Helper alias for routes that consume bodies — keeps types tidy.
export type Validated<S extends ZodTypeAny> = z.infer<S>;
