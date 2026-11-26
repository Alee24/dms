import { Injectable, LoggerService } from '@nestjs/common';
import { redactSensitive } from '../crypto.util';

@Injectable()
export class StructuredLoggerService implements LoggerService {
  private write(level: string, message: unknown, context?: string, meta?: unknown) {
    const entry = {
      timestamp: new Date().toISOString(),
      service: 'dms-backend',
      level,
      context: context ?? 'Application',
      message: typeof message === 'string' ? message : redactSensitive(message),
      ...(meta ? { meta: redactSensitive(meta) } : {}),
    };
    const line = JSON.stringify(entry);
    if (level === 'error') {
      process.stderr.write(line + '\n');
    } else {
      process.stdout.write(line + '\n');
    }
  }

  log(message: unknown, context?: string) {
    this.write('info', message, context);
  }

  error(message: unknown, trace?: string, context?: string) {
    this.write('error', message, context, trace ? { trace } : undefined);
  }

  warn(message: unknown, context?: string) {
    this.write('warn', message, context);
  }

  debug(message: unknown, context?: string) {
    if (process.env.LOG_LEVEL === 'debug') {
      this.write('debug', message, context);
    }
  }

  verbose(message: unknown, context?: string) {
    if (process.env.LOG_LEVEL === 'verbose') {
      this.write('verbose', message, context);
    }
  }
}
