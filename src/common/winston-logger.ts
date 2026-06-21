import { LoggerService } from '@nestjs/common';
import * as winston from 'winston';
import * as path from 'path';

const logFile = process.env.LOG_FILE || 'logs/requests.log';
const errorFile = process.env.ERROR_LOG_FILE || 'logs/errors.log';

export const winstonInstance = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json(),
  ),
  transports: [
    new winston.transports.File({
      filename: path.resolve(process.cwd(), errorFile),
      level: 'error',
    }),
    new winston.transports.File({
      filename: path.resolve(process.cwd(), logFile),
    }),
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple(),
      ),
    }),
  ],
});

/**
 * Adapts winston to Nest's internal LoggerService interface so that
 * framework-level logs (bootstrap, routes, etc.) also flow to file.
 */
export class WinstonLogger implements LoggerService {
  log(message: any, context?: string) {
    winstonInstance.info({ message, context });
  }
  error(message: any, trace?: string, context?: string) {
    winstonInstance.error({ message, trace, context });
  }
  warn(message: any, context?: string) {
    winstonInstance.warn({ message, context });
  }
  debug(message: any, context?: string) {
    winstonInstance.debug({ message, context });
  }
  verbose(message: any, context?: string) {
    winstonInstance.verbose({ message, context });
  }
}
