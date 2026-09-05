export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const weights: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function threshold(): number {
  const raw = (process.env.LOG_LEVEL ?? 'info').toLowerCase();
  return raw in weights ? weights[raw as LogLevel] : weights.info;
}

function format(value: unknown): string {
  if (value instanceof Error) return value.stack ?? value.message;
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export interface Logger {
  debug(message: string, ...extra: unknown[]): void;
  info(message: string, ...extra: unknown[]): void;
  warn(message: string, ...extra: unknown[]): void;
  error(message: string, ...extra: unknown[]): void;
}

export function createLogger(scope: string): Logger {
  const emit = (level: LogLevel, message: string, extra: unknown[]): void => {
    if (weights[level] < threshold()) return;
    const line = [new Date().toISOString(), level.toUpperCase().padEnd(5), `[${scope}]`, message, ...extra.map(format)].join(' ');
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.log(line);
  };

  return {
    debug: (message, ...extra) => emit('debug', message, extra),
    info: (message, ...extra) => emit('info', message, extra),
    warn: (message, ...extra) => emit('warn', message, extra),
    error: (message, ...extra) => emit('error', message, extra),
  };
}
