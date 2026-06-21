import { Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

function ensureFile(filePath: string, defaultContent: any) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(defaultContent, null, 2));
  }
}

/**
 * Simple JSON-file backed storage used for contacts archive, metrics
 * counters, and rate-limiting state. Not meant for high concurrency,
 * but sufficient for a small landing-page backend without a DB.
 */
@Injectable()
export class FileStorageService {
  private contactsFile = path.resolve(
    process.cwd(),
    process.env.CONTACTS_FILE || 'data/contacts.json',
  );
  private metricsFile = path.resolve(
    process.cwd(),
    process.env.METRICS_FILE || 'data/metrics.json',
  );
  private rateLimitFile = path.resolve(
    process.cwd(),
    process.env.RATE_LIMIT_FILE || 'data/rate-limit.json',
  );

  constructor() {
    ensureFile(this.contactsFile, []);
    ensureFile(this.metricsFile, {
      totalRequests: 0,
      successful: 0,
      failed: 0,
      bySentiment: {},
      byType: {},
      lastUpdated: null,
    });
    ensureFile(this.rateLimitFile, {});
  }

  private readJson(filePath: string) {
    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(raw || 'null');
    } catch {
      return null;
    }
  }

  private writeJson(filePath: string, data: any) {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  }

  appendContact(entry: Record<string, any>) {
    const list = this.readJson(this.contactsFile) || [];
    list.push({ ...entry, createdAt: new Date().toISOString() });
    this.writeJson(this.contactsFile, list);
  }

  getContacts() {
    return this.readJson(this.contactsFile) || [];
  }

  // ---- Metrics ----
  getMetrics() {
    return (
      this.readJson(this.metricsFile) || {
        totalRequests: 0,
        successful: 0,
        failed: 0,
        bySentiment: {},
        byType: {},
        lastUpdated: null,
      }
    );
  }

  recordMetric(opts: {
    success: boolean;
    sentiment?: string;
    requestType?: string;
  }) {
    const metrics = this.getMetrics();
    metrics.totalRequests += 1;
    if (opts.success) metrics.successful += 1;
    else metrics.failed += 1;

    if (opts.sentiment) {
      metrics.bySentiment[opts.sentiment] =
        (metrics.bySentiment[opts.sentiment] || 0) + 1;
    }
    if (opts.requestType) {
      metrics.byType[opts.requestType] =
        (metrics.byType[opts.requestType] || 0) + 1;
    }
    metrics.lastUpdated = new Date().toISOString();
    this.writeJson(this.metricsFile, metrics);
    return metrics;
  }

  // ---- Rate limiting ----
  getRateLimitState(key: string): number[] {
    const all = this.readJson(this.rateLimitFile) || {};
    return all[key] || [];
  }

  setRateLimitState(key: string, timestamps: number[]) {
    const all = this.readJson(this.rateLimitFile) || {};
    all[key] = timestamps;
    this.writeJson(this.rateLimitFile, all);
  }
}
