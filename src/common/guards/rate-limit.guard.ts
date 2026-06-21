import {
  CanActivate,
  ExecutionContext,
  Injectable,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { FileStorageService } from '../../storage/file-storage.service';

/**
 * Sliding-window rate limiter backed by a JSON file (no Redis/DB needed).
 * Limits are configured via RATE_LIMIT_TTL (seconds) and RATE_LIMIT_LIMIT
 * (max requests per window) environment variables.
 */
@Injectable()
export class FileRateLimitGuard implements CanActivate {
  constructor(private readonly storage: FileStorageService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const ip =
      req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.ip ||
      req.connection?.remoteAddress ||
      'unknown';

    const ttlSeconds = parseInt(process.env.RATE_LIMIT_TTL || '60', 10);
    const limit = parseInt(process.env.RATE_LIMIT_LIMIT || '5', 10);

    const now = Date.now();
    const windowStart = now - ttlSeconds * 1000;
    const key = `${req.route?.path || req.url}:${ip}`;

    const timestamps = this.storage
      .getRateLimitState(key)
      .filter((ts) => ts > windowStart);

    if (timestamps.length >= limit) {
      throw new HttpException(
        {
          message: `Too many requests. Limit is ${limit} per ${ttlSeconds}s. Try again later.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    timestamps.push(now);
    this.storage.setRateLimitState(key, timestamps);
    return true;
  }
}
