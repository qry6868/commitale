import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

/** The AI coding tools whose local logs are read. */
export type Tool = 'Claude Code' | 'Codex' | 'DeepSeek Harness' | 'Antigravity' | 'Gemini CLI' | 'WorkBuddy';

/** One model call, as a tool's log recorded it. Input never includes cache tokens. */
export interface Usage {
  tool: Tool;
  session: string;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  /** Local hour of the day, 0 to 23, and minute. */
  hour: number;
  minute: number;
  model: string;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/** Why some logs could not be read: this Node is too old for their format. */
export type Skipped = 'zstd' | 'sqlite';

/**
 * A log's lines, streamed: heavy users' session logs can run to hundreds of MB, past
 * the largest string Node can hold, so reading a file whole would silently drop it.
 */
export async function* lines(file: string): AsyncGenerator<string> {
  const stream = createReadStream(file, { encoding: 'utf8' });
  const reader = createInterface({ input: stream, crlfDelay: Infinity });
  try {
    for await (const line of reader) yield line;
  } catch {
    // Vanished or unreadable mid-way: keep what was read.
  } finally {
    reader.close();
    stream.destroy();
  }
}

export function parse(line: string): any {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}

export function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}

export function text(v: unknown): string | undefined {
  return typeof v === 'string' && v !== '' ? v : undefined;
}

/** Drops date suffixes such as -20250514; skips placeholder models. */
export function modelName(model: unknown): string {
  if (typeof model !== 'string' || !model || model.startsWith('<')) return 'unknown';
  return model.replace(/-\d{8}$/, '');
}

/** The date and time of day on this machine's clock, for a `Usage`. */
export function localClock(when: string | number): Pick<Usage, 'date' | 'hour' | 'minute'> {
  const d = new Date(when);
  if (Number.isNaN(d.getTime())) return { date: '0000-00-00', hour: 0, minute: 0 };
  return { date: localDate(when), hour: d.getHours(), minute: d.getMinutes() };
}

/** The calendar date on this machine's clock, matching what the user lived through. */
export function localDate(when: string | number): string {
  const d = new Date(when);
  if (Number.isNaN(d.getTime())) return '0000-00-00';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
