import { NextFunction, Request, Response } from 'express';
import httpStatus from 'http-status';
import AppError from '../errors/AppError';

/*
  Small in-memory rate limiter (per visitor IP).
  Note: on Vercel every server instance has its own memory, so this is a
  best-effort brake against spam rather than an exact global limit.
*/
const clientIp = (req: Request) =>
  (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0].trim() ||
  req.socket?.remoteAddress ||
  'unknown';

export const rateLimit = ({
  windowMs,
  max,
  message,
}: {
  windowMs: number;
  max: number;
  message: string;
}) => {
  const hits = new Map<string, number[]>();
  return (req: Request, _res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = clientIp(req);
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      return next(new AppError(httpStatus.TOO_MANY_REQUESTS, message));
    }
    recent.push(now);
    hits.set(key, recent);
    // keep memory small
    if (hits.size > 5000) {
      for (const [k, times] of hits) {
        if (!times.some((t) => now - t < windowMs)) hits.delete(k);
      }
    }
    next();
  };
};
