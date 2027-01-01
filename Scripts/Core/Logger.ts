export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

export interface LogEntry {
  timestampMs: number;
  level: LogLevel;
  scope: string;
  message: string;
  detail?: unknown;
}

const MAX_RING_BUFFER = 200;

export class GameLogger {
  private readonly buffer: LogEntry[] = [];
  private errorCount = 0;

  log(level: LogLevel, scope: string, message: string, detail?: unknown): void {
    const entry: LogEntry = {
      timestampMs: Date.now(),
      level,
      scope,
      message,
      detail,
    };
    this.buffer.push(entry);
    if (this.buffer.length > MAX_RING_BUFFER) {
      this.buffer.shift();
    }
    if (level === 'ERROR') {
      this.errorCount++;
      console.error(`[${scope}] ${message}`, detail ?? '');
    } else if (level === 'WARN') {
      console.warn(`[${scope}] ${message}`, detail ?? '');
    } else if (level === 'INFO') {
      console.info(`[${scope}] ${message}`, detail ?? '');
    }
  }

  info(scope: string, message: string, detail?: unknown): void {
    this.log('INFO', scope, message, detail);
  }

  warn(scope: string, message: string, detail?: unknown): void {
    this.log('WARN', scope, message, detail);
  }

  error(scope: string, message: string, detail?: unknown): void {
    this.log('ERROR', scope, message, detail);
  }

  getErrorCount(): number {
    return this.errorCount;
  }

  getRecent(count = 40): LogEntry[] {
    return this.buffer.slice(-count);
  }

  clear(): void {
    this.buffer.length = 0;
    this.errorCount = 0;
  }
}

export const logger = new GameLogger();
