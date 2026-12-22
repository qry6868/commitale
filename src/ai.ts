import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { antigravityDbs, readAntigravity } from './ai/antigravity.ts';
import { lines, localDate, modelName, num, parse, type Skipped, type Usage } from './ai/common.ts';
import { dshLogs, readDsh } from './ai/dsh.ts';
import { geminiChats, readGemini } from './ai/gemini.ts';
import { readWorkbuddy, workbuddyLogs } from './ai/workbuddy.ts';
import type { Wrapped } from './stats.ts';

/**
 * Token usage from AI coding tools, read from the logs they keep on this machine.
 * Only usage counts, timestamps and model names are read: never prompts, replies or code.
 */
export interface AiStats {
  /** Everything: input, output and cache reads and writes. */
  tokens: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  sessions: number;
  activeDays: number;
  tools: { name: string; tokens: number }[];
  models: { name: string; tokens: number }[];
  byMonth: number[];
  busiestDay: { date: string; tokens: number };
  previous?: { year: number; tokens: number; partial: boolean };
  /** Set once commits are known; see aiStyle(). */
  style?: AiStyleId;
}

/** Where each tool's logs are looked for. A tool left out is not read. */
export interface AiSources {
  /** Claude Code: folders of project logs. */
  claude?: string[];
  /** Codex: session folders. */
  codex?: string[];
  /** DeepSeek Harness: `sessions` folders. */
  dsh?: string[];
  /** Antigravity: `conversations` folders. */
  antigravity?: string[];
  /** Gemini CLI: `tmp` folders. */
  gemini?: string[];
  /** WorkBuddy: `projects` folders. */
  workbuddy?: string[];
}

/** A tool's own variable can name several folders, separated by commas. */
const listed = (value: string | undefined): string[] | undefined => {
  const dirs = value?.split(',').map((dir) => dir.trim()).filter(Boolean);
  return dirs?.length ? dirs : undefined;
};

/** The folders each tool uses by default, or the ones its own environment variable names. */
export function defaultAiSources(): AiSources {
  const home = homedir();
  const env = process.env;
  // The Antigravity app, CLI and IDE each keep their own folder beside Gemini CLI's.
  const antigravity = listed(env.ANTIGRAVITY_DATA_DIR) ?? [
    ...['antigravity', 'antigravity-cli', 'antigravity-ide', 'antigravity-acp'].map((app) => join(home, '.gemini', app)),
    join(env.XDG_CONFIG_HOME || join(home, '.config'), 'antigravity'),
  ];
  return {
    claude: [join(env.CLAUDE_CONFIG_DIR || join(home, '.claude'), 'projects')],
    codex: [join(env.CODEX_HOME || join(home, '.codex'), 'sessions')],
    dsh: (listed(env.DSH_HOME) ?? [join(home, '.dsh')]).map((root) => join(root, 'sessions')),
    antigravity: antigravity.flatMap((root) => [join(root, 'conversations'), join(root, 'implicit')]),
    gemini: listed(env.GEMINI_DATA_DIR) ?? [join(home, '.gemini', 'tmp')],
    workbuddy: (listed(env.WORKBUDDY_HOME) ?? [join(home, '.workbuddy')]).map((root) => join(root, 'projects')),
  };
}

export function hasAiSources(sources: AiSources = defaultAiSources()): boolean {
  return Object.values(sources).flat().some((dir) => existsSync(dir));
}

export interface AiOptions {
  year: number;
  /** Compare with last year only up to this date (YYYY-MM-DD) while `year` is still running. */
  cutoff?: string;
  sources?: AiSources;
  /** Called after each log file, with the number of files to read in all. */
  progress?: (total: number) => void;
  /** Called when logs are left out because this Node can't read their format. */
  skipped?: (why: Skipped) => void;
}

export async function readAiUsage({ year, cutoff, sources = defaultAiSources(), progress, skipped }: AiOptions): Promise<AiStats | undefined> {
  // Logs untouched since before last year can't hold anything we count.
  const since = new Date(year - 1, 0, 1).getTime();
  const usage: Usage[] = [];
  const seen = new Set<string>();
  const skip = (why: Skipped): void => skipped?.(why);
  const files = (dirs: string[] | undefined, find: (dir: string) => Iterable<string>): string[] => (dirs ?? []).flatMap((dir) => [...find(dir)]);
  // Each tool: its log files, and how to read one.
  const tools: [files: string[], read: (file: string) => Promise<void>][] = [
    [files(sources.claude, (dir) => jsonlFiles(dir, since)), (file) => readClaude(file, usage, seen)],
    [files(sources.codex, (dir) => jsonlFiles(dir, since)), (file) => readCodex(file, usage)],
    [files(sources.dsh, (dir) => dshLogs(dir, since)), (file) => readDsh(file, usage, seen, skip)],
    [files(sources.antigravity, (dir) => antigravityDbs(dir, since)), (file) => readAntigravity(file, usage, seen, skip)],
    [files(sources.gemini, (dir) => geminiChats(dir, since)), (file) => readGemini(file, usage, seen)],
    [files(sources.workbuddy, (dir) => workbuddyLogs(dir, since)), (file) => readWorkbuddy(file, usage, seen)],
  ];
  const fileCount = tools.reduce((n, [list]) => n + list.length, 0);
  for (const [list, read] of tools) {
    for (const file of list) {
      await read(file);
      progress?.(fileCount);
    }
  }

  const current = usage.filter((u) => u.date.startsWith(`${year}-`));
  if (current.length === 0) return undefined;
  const stats = aggregate(current);

  const before = usage.filter((u) => u.date.startsWith(`${year - 1}-`) && (!cutoff || u.date <= cutoff));
  if (before.length > 0) {
    stats.previous = { year: year - 1, tokens: before.reduce((s, u) => s + total(u), 0), partial: Boolean(cutoff) };
  }
  return stats;
}

export type AiStyleId = 'spotChecker' | 'pairProgrammer' | 'navigator' | 'delegator' | 'vibeCoder';

/**
 * How much you lean on AI, from the year's total tokens. Anthropic puts the average
 * Claude Code user at about $13 per active day, which works out to a few billion
 * tokens a year, so the middle tier sits there, with tiers about 4-5x apart.
 */
export function aiStyle(w: Wrapped): AiStyleId | undefined {
  if (!w.ai) return undefined;
  const tokens = w.ai.tokens;
  if (tokens < 500_000_000) return 'spotChecker';
  if (tokens < 2_000_000_000) return 'pairProgrammer';
  if (tokens < 10_000_000_000) return 'navigator';
  if (tokens < 40_000_000_000) return 'delegator';
  return 'vibeCoder';
}

/**
 * Claude Code: one JSON object per line; assistant messages carry `message.usage`.
 * A streamed reply can be logged more than once, so each message id counts once.
 */
async function readClaude(file: string, out: Usage[], seen: Set<string>): Promise<void> {
  for await (const line of lines(file)) {
    if (!line.includes('"usage"')) continue;
    const o = parse(line);
    const usage = o?.message?.usage;
    if (o?.type !== 'assistant' || !usage || typeof o.timestamp !== 'string') continue;
    if (o.message.id) {
      const key = `${o.message.id}:${o.requestId ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push({
      tool: 'Claude Code',
      session: String(o.sessionId ?? file),
      date: localDate(o.timestamp),
      model: modelName(o.message.model),
      input: num(usage.input_tokens),
      output: num(usage.output_tokens),
      cacheRead: num(usage.cache_read_input_tokens),
      cacheWrite: num(usage.cache_creation_input_tokens),
    });
  }
}

/**
 * Codex: `token_count` events carry the session's running total, so each event
 * contributes what it added since the one before.
 */
async function readCodex(file: string, out: Usage[]): Promise<void> {
  let model = 'unknown';
  let prev = { input: 0, cached: 0, output: 0, total: 0 };
  for await (const line of lines(file)) {
    if (!line.includes('token_count') && !line.includes('"model"')) continue;
    const o = parse(line);
    const p = o?.payload;
    if (typeof p?.model === 'string') model = modelName(p.model);
    const t = p?.type === 'token_count' ? p.info?.total_token_usage : undefined;
    if (!t || typeof o.timestamp !== 'string') continue;
    const cur = {
      input: num(t.input_tokens),
      cached: num(t.cached_input_tokens),
      output: num(t.output_tokens),
      total: num(t.total_tokens) || num(t.input_tokens) + num(t.output_tokens),
    };
    if (cur.total > prev.total) {
      out.push({
        tool: 'Codex',
        session: file,
        date: localDate(o.timestamp),
        model,
        input: Math.max(0, cur.input - cur.cached - (prev.input - prev.cached)),
        output: Math.max(0, cur.output - prev.output),
        cacheRead: Math.max(0, cur.cached - prev.cached),
        cacheWrite: 0,
      });
    }
    prev = cur;
  }
}

function aggregate(usage: Usage[]): AiStats {
  const byTool = new Map<string, number>();
  const byModel = new Map<string, number>();
  const byDay = new Map<string, number>();
  const sessions = new Set<string>();
  const byMonth = new Array<number>(12).fill(0);
  const sums = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  for (const u of usage) {
    const n = total(u);
    sums.input += u.input;
    sums.output += u.output;
    sums.cacheRead += u.cacheRead;
    sums.cacheWrite += u.cacheWrite;
    byTool.set(u.tool, (byTool.get(u.tool) ?? 0) + n);
    if (u.model !== 'unknown') byModel.set(u.model, (byModel.get(u.model) ?? 0) + n);
    byDay.set(u.date, (byDay.get(u.date) ?? 0) + n);
    byMonth[Number(u.date.slice(5, 7)) - 1] += n;
    sessions.add(`${u.tool}:${u.session}`);
  }
  const ranked = (m: Map<string, number>) =>
    [...m].map(([name, tokens]) => ({ name, tokens })).filter((r) => r.tokens > 0).sort((a, b) => b.tokens - a.tokens);
  const [busiest] = [...byDay].sort((a, b) => b[1] - a[1]);
  return {
    tokens: sums.input + sums.output + sums.cacheRead + sums.cacheWrite,
    ...sums,
    sessions: sessions.size,
    activeDays: byDay.size,
    tools: ranked(byTool),
    models: ranked(byModel),
    byMonth,
    busiestDay: { date: busiest[0], tokens: busiest[1] },
  };
}

function* jsonlFiles(dir: string, since: number, depth = 0): Generator<string> {
  if (depth > 5) return;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const path = join(dir, e.name);
    if (e.isDirectory()) yield* jsonlFiles(path, since, depth + 1);
    else if (e.name.endsWith('.jsonl')) {
      try {
        if (statSync(path).mtimeMs >= since) yield path;
      } catch {
        // Vanished or unreadable: skip it.
      }
    }
  }
}

function total(u: Usage): number {
  return u.input + u.output + u.cacheRead + u.cacheWrite;
}
