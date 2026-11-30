import db from '@/db';
import { initDb } from '@/db/init';

const WINDOW_MS = 60_000;
const DEFAULT_MAX_REQUESTS_PER_WINDOW = 120;
const CLEANUP_INTERVAL_MS = 5 * 60_000;

export interface ApiKeyRateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtUnixSec: number;
  retryAfterSeconds: number;
}

let tableEnsured = false;
let lastCleanupMs = 0;

function ensureRateLimitTable(): void {
  if (tableEnsured) return;
  try {
    db.prepare('SELECT 1 FROM api_key_rate_limits LIMIT 1').get();
    tableEnsured = true;
  } catch {
    initDb();
    tableEnsured = true;
  }
}

function getMaxRequestsPerWindow(): number {
  const raw = process.env.API_RATE_LIMIT_PER_MIN;
  if (!raw) return DEFAULT_MAX_REQUESTS_PER_WINDOW;
  const parsed = parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 10 || parsed > 6000) {
    return DEFAULT_MAX_REQUESTS_PER_WINDOW;
  }
  return parsed;
}

export function checkApiKeyRateLimit(apiKeyId: number): ApiKeyRateLimitResult {
  ensureRateLimitTable();

  const nowMs = Date.now();
  const limit = getMaxRequestsPerWindow();
  const windowStartMs = Math.floor(nowMs / WINDOW_MS) * WINDOW_MS;
  const resetAtMs = windowStartMs + WINDOW_MS;
  const resetAtUnixSec = Math.ceil(resetAtMs / 1000);

  const tx = db.transaction((): ApiKeyRateLimitResult => {
    if (nowMs - lastCleanupMs >= CLEANUP_INTERVAL_MS) {
      lastCleanupMs = nowMs;
      db.prepare('DELETE FROM api_key_rate_limits WHERE windowStartMs < ?').run(windowStartMs);
    }

    const row = db
      .prepare(
        'SELECT requestCount FROM api_key_rate_limits WHERE apiKeyId = ? AND windowStartMs = ?'
      )
      .get(apiKeyId, windowStartMs) as { requestCount: number } | undefined;

    const currentCount = row?.requestCount ?? 0;

    if (currentCount >= limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
      return {
        allowed: false,
        limit,
        remaining: 0,
        resetAtUnixSec,
        retryAfterSeconds,
      };
    }

    const nextCount = currentCount + 1;
    db.prepare(`
      INSERT INTO api_key_rate_limits (apiKeyId, windowStartMs, requestCount)
      VALUES (?, ?, 1)
      ON CONFLICT(apiKeyId, windowStartMs) DO UPDATE SET
        requestCount = requestCount + 1
    `).run(apiKeyId, windowStartMs);

    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - nextCount),
      resetAtUnixSec,
      retryAfterSeconds: 0,
    };
  });

  return tx();
}