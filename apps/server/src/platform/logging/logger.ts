import { currentCorrelation } from "./correlation.js";

// Structured JSON logger with PII-aware redaction.
// Mirrors pino's API surface so we can swap implementations without churn.

type Level = "debug" | "info" | "warn" | "error" | "fatal";

const LEVELS: Record<Level, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  fatal: 50,
};

const REDACT_KEYS = new Set([
  "password",
  "passwordhash",
  "token",
  "accesstoken",
  "refreshtoken",
  "authorization",
  "cookie",
  "secret",
  "apikey",
  "ssn",
]);

function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[truncated]";
  if (value == null) return value;
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (REDACT_KEYS.has(k.toLowerCase())) {
      out[k] = "[redacted]";
    } else {
      out[k] = redact(v, depth + 1);
    }
  }
  return out;
}

function fmtError(err: unknown): Record<string, unknown> {
  if (err instanceof Error) {
    return {
      name: err.name,
      message: err.message,
      stack: err.stack,
      ...(err as unknown as Record<string, unknown>),
    };
  }
  return { value: err };
}

export interface Logger {
  child(bindings: Record<string, unknown>): Logger;
  debug(msg: string, fields?: Record<string, unknown>): void;
  info(msg: string, fields?: Record<string, unknown>): void;
  warn(msg: string, fields?: Record<string, unknown>): void;
  error(msg: string, fields?: Record<string, unknown>): void;
  fatal(msg: string, fields?: Record<string, unknown>): void;
}

class JsonLogger implements Logger {
  private readonly minLevel: number;
  private readonly bindings: Record<string, unknown>;

  constructor(level: Level, bindings: Record<string, unknown> = {}) {
    this.minLevel = LEVELS[level];
    this.bindings = bindings;
  }

  child(extra: Record<string, unknown>): Logger {
    return new JsonLogger(
      this.levelName(),
      { ...this.bindings, ...extra },
    );
  }

  private levelName(): Level {
    const entry = Object.entries(LEVELS).find(([, v]) => v === this.minLevel);
    return (entry?.[0] as Level) ?? "info";
  }

  private write(level: Level, msg: string, fields?: Record<string, unknown>) {
    if (LEVELS[level] < this.minLevel) return;
    const corr = currentCorrelation();
    const payload: Record<string, unknown> = {
      ts: new Date().toISOString(),
      level,
      msg,
      ...this.bindings,
      ...(corr ? { cid: corr.correlationId, uid: corr.userId, op: corr.operationName } : {}),
    };
    if (fields) {
      const safe = redact(fields) as Record<string, unknown>;
      if (safe.err) safe.err = fmtError(safe.err);
      Object.assign(payload, safe);
    }
    const line = JSON.stringify(payload);
    if (level === "error" || level === "fatal") {
      process.stderr.write(line + "\n");
    } else {
      process.stdout.write(line + "\n");
    }
  }

  debug(msg: string, fields?: Record<string, unknown>): void {
    this.write("debug", msg, fields);
  }
  info(msg: string, fields?: Record<string, unknown>): void {
    this.write("info", msg, fields);
  }
  warn(msg: string, fields?: Record<string, unknown>): void {
    this.write("warn", msg, fields);
  }
  error(msg: string, fields?: Record<string, unknown>): void {
    this.write("error", msg, fields);
  }
  fatal(msg: string, fields?: Record<string, unknown>): void {
    this.write("fatal", msg, fields);
  }
}

let root: Logger | null = null;

export function initLogger(level: Level, service: string): Logger {
  root = new JsonLogger(level, { service });
  return root;
}

export function getLogger(): Logger {
  if (!root) root = new JsonLogger("info", { service: "server" });
  return root;
}
