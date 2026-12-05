interface BucketEntry {
  count: number;
  resetAt: number;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, BucketEntry>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number
  ) {}

  consume(key: string): { allowed: boolean; retryAfterSeconds: number; remaining: number } {
    const now = Date.now();
    const existing = this.buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      if (this.buckets.size > 5000) {
        this.prune(now);
      }
      return {
        allowed: true,
        retryAfterSeconds: 0,
        remaining: Math.max(0, this.maxRequests - 1),
      };
    }

    if (existing.count >= this.maxRequests) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
        remaining: 0,
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, this.maxRequests - existing.count),
    };
  }

  private prune(now: number): void {
    for (const [k, v] of this.buckets.entries()) {
      if (v.resetAt <= now) {
        this.buckets.delete(k);
      }
    }
  }
}

export const activationRateLimiter = new SlidingWindowRateLimiter(10, 15 * 60 * 1000);
export const qrCreationRateLimiter = new SlidingWindowRateLimiter(60, 10 * 60 * 1000);
export const batchCreationRateLimiter = new SlidingWindowRateLimiter(15, 10 * 60 * 1000);

// AI Review Assistant & Smart Hub click burst rate limiters
export const reviewIpRateLimiter = new SlidingWindowRateLimiter(18, 15 * 60 * 1000);
export const reviewSessionWindowLimiter = new SlidingWindowRateLimiter(3, 30 * 60 * 1000);
export const hubClickRateLimiter = new SlidingWindowRateLimiter(120, 5 * 60 * 1000);

const sessionCooldowns = new Map<string, number>();
const activeSessionJobs = new Set<string>();
const globalConcurrentLimit = 25;

export function checkAndStartSessionCooldown(
  sessionId: string,
  cooldownMs = 10_000
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const nextAllowed = sessionCooldowns.get(sessionId) ?? 0;
  if (nextAllowed > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((nextAllowed - now) / 1000)),
    };
  }
  sessionCooldowns.set(sessionId, now + cooldownMs);
  if (sessionCooldowns.size > 5000) {
    for (const [key, expires] of sessionCooldowns.entries()) {
      if (expires <= now) sessionCooldowns.delete(key);
    }
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function acquireReviewSessionLock(sessionId: string): { allowed: boolean; reason?: string } {
  if (activeSessionJobs.has(sessionId)) {
    return { allowed: false, reason: 'A review draft is already being generated for this session.' };
  }
  if (activeSessionJobs.size >= globalConcurrentLimit) {
    return { allowed: false, reason: 'Review assistant is busy. Please try again in a few seconds.' };
  }
  activeSessionJobs.add(sessionId);
  return { allowed: true };
}

export function releaseReviewSessionLock(sessionId: string): void {
  activeSessionJobs.delete(sessionId);
}

// Account sign-in & sign-up brute-force limiters
export const loginRateLimiter = new SlidingWindowRateLimiter(10, 15 * 60 * 1000);
export const signupRateLimiter = new SlidingWindowRateLimiter(10, 60 * 60 * 1000);
