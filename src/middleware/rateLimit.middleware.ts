import { Request, Response, NextFunction } from 'express';

/**
 * Lightweight in-memory fixed-window rate limiter keyed by client IP.
 * Note: on serverless hosts each warm instance keeps its own counters,
 * so this is a per-instance cap, not a global one.
 */
export const rateLimit = ({ windowMs, max, name }: { windowMs: number; max: number; name: string }) => {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();

    // Opportunistic cleanup so the map does not grow forever
    if (hits.size > 5000) {
      for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
    }

    const key = req.ip || req.socket.remoteAddress || 'unknown';
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count++;

    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, max - entry.count)));

    if (entry.count > max) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfter));
      console.warn(`[RateLimit:${name}] Blocked ${key} (${entry.count}/${max})`);
      res.status(429).json({ success: false, error: 'Too many requests. Please try again later.' });
      return;
    }

    next();
  };
};
