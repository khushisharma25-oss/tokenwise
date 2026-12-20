export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

export interface RateLimiterOptions {
  maxRequests: number;
  windowMs: number;
  maxTrackedKeys?: number;
}

export interface SlidingWindowRateLimiter {
  check: (key: string, nowMs?: number) => RateLimitResult;
  reset: () => void;
}

/**
 * In-memory sliding-window per-IP rate limiter.
 * Suitable for single-instance servers and local development.
 * For horizontally scaled / serverless multi-region production deployments,
 * back this interface with a shared store (e.g. Upstash Redis or Postgres).
 */
export function createSlidingWindowRateLimiter(
  options: RateLimiterOptions
): SlidingWindowRateLimiter {
  const maxRequests = Math.max(1, Math.floor(options.maxRequests));
  const windowMs = Math.max(1000, Math.floor(options.windowMs));
  const maxTrackedKeys = options.maxTrackedKeys ?? 10_000;

  const hitsByKey = new Map<string, number[]>();

  function pruneExpired(nowMs: number) {
    const cutoff = nowMs - windowMs;
    for (const [key, timestamps] of hitsByKey.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        hitsByKey.delete(key);
      } else if (fresh.length !== timestamps.length) {
        hitsByKey.set(key, fresh);
      }
    }
  }

  return {
    check(rawKey: string, nowMs: number = Date.now()): RateLimitResult {
      const key = (rawKey || 'unknown').trim().slice(0, 128) || 'unknown';

      if (hitsByKey.size > maxTrackedKeys) {
        pruneExpired(nowMs);
        // Hard eviction guard against memory exhaustion under IP spoofing floods
        if (hitsByKey.size > maxTrackedKeys) {
          const oldestKey = hitsByKey.keys().next().value;
          if (oldestKey !== undefined) {
            hitsByKey.delete(oldestKey);
          }
        }
      }

      const cutoff = nowMs - windowMs;
      const existing = (hitsByKey.get(key) ?? []).filter((ts) => ts > cutoff);

      if (existing.length >= maxRequests) {
        const oldestInWindow = existing[0] ?? nowMs;
        const resetAtMs = oldestInWindow + windowMs;
        const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
        hitsByKey.set(key, existing);
        return {
          allowed: false,
          limit: maxRequests,
          remaining: 0,
          resetAtMs,
          retryAfterSeconds,
        };
      }

      existing.push(nowMs);
      hitsByKey.set(key, existing);

      const oldestInWindow = existing[0] ?? nowMs;
      return {
        allowed: true,
        limit: maxRequests,
        remaining: Math.max(0, maxRequests - existing.length),
        resetAtMs: oldestInWindow + windowMs,
        retryAfterSeconds: 0,
      };
    },
    reset() {
      hitsByKey.clear();
    },
  };
}

/**
 * Extracts a normalized client IP address from standard proxy headers or socket address.
 */
export function extractClientIp(
  headers: Record<string, string | string[] | undefined>,
  fallbackIp?: string
): string {
  const getHeader = (name: string): string | undefined => {
    const val = headers[name] ?? headers[name.toLowerCase()];
    if (Array.isArray(val)) return val[0];
    return val;
  };

  const forwarded = getHeader('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 128);
  }

  const realIp = getHeader('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 128);

  const cfIp = getHeader('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp.slice(0, 128);

  return fallbackIp?.trim().slice(0, 128) || 'unknown';
}
