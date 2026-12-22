/**
 * Writes logs in the shapes AI coding tools keep them, for the demo and the tests:
 * DeepSeek Harness sessions, Antigravity conversations, Gemini CLI chats and WorkBuddy
 * sessions. (Claude Code and Codex logs are plain enough to write inline.)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as zlib from 'node:zlib';

export interface Tokens {
  input: number;
  output: number;
  cacheRead?: number;
  cacheWrite?: number;
}

const write = (file: string, data: string | Uint8Array): string => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  return file;
};

/** Zstandard arrived in Node 22.15; SQLite in 22.5. */
export const canWriteZstd = typeof (zlib as { zstdCompressSync?: unknown }).zstdCompressSync === 'function';
const sqlite = (process as any).getBuiltinModule?.('node:sqlite') as typeof import('node:sqlite') | undefined;
export const canWriteSqlite = Boolean(sqlite);

// --- DeepSeek Harness ---

export const dsh = {
  header: (id: string, extra: object = {}) => ({ type: 'session', version: 4, id, createdAt: 0, cwd: '/code/app', isSeeded: false, delegationDepth: 0, ...extra }),
  request: (seq: number, model: string) => ({ type: 'request/header', seq, time: 0, data: { header: { config: { provider: 'deepseek', model } }, reason: 'turn' } }),
  usage: (t: Tokens) => ({ inputTokens: t.input, outputTokens: t.output, cacheReadTokens: t.cacheRead ?? 0, cacheWriteTokens: t.cacheWrite ?? 0, totalTokens: t.input + t.output + (t.cacheRead ?? 0) + (t.cacheWrite ?? 0) }),
  message: (seq: number, time: number, id: string, t: Tokens, model = 'deepseek-v4-pro') => ({
    type: 'assistant/message',
    seq,
    time,
    data: { turn: 1, step: seq, message: { role: 'assistant', id, content: [{ type: 'text', text: 'secret reply text' }], source: { kind: 'model', provider: 'deepseek', model } }, usage: dsh.usage(t), stream: [] },
  }),
  attempt: (seq: number, time: number, t: Tokens) => ({
    type: 'assistant/attempt',
    seq,
    time,
    data: { turn: 1, step: seq, stream: [{ type: 'chunk', time, chunk: { type: 'usage', usage: dsh.usage(t) } }, { type: 'chunk', time, chunk: { type: 'finish', reason: { kind: 'error' } } }] },
  }),
  compaction: (seq: number, time: number, id: string, t: Tokens, model = 'deepseek-flash') => ({ type: 'compaction/summary', seq, time, data: { compactionId: id, provider: 'deepseek', model, usage: dsh.usage(t) } }),
};

/**
 * A session log as dsh writes it: one Zstandard frame per batch of lines. `cut` drops
 * that many bytes off the end, like a log caught mid-write.
 */
export function writeDshLog(sessionsDir: string, workspace: string, session: string, batches: object[][], options: { compress?: boolean; version?: number; cut?: number } = {}): string {
  const { compress = true, version = 4, cut = 0 } = options;
  const texts = batches.map((batch) => batch.map((event) => `${JSON.stringify(event)}\n`).join(''));
  const name = `session.v${version}.jsonl`;
  const dir = join(sessionsDir, workspace, session);
  if (!compress) return write(join(dir, name), texts.join(''));
  const frames = Buffer.concat(texts.map((t) => (zlib as any).zstdCompressSync(Buffer.from(t))));
  return write(join(dir, `${name}.zstd`), frames.subarray(0, frames.length - cut));
}

// --- Antigravity ---

/** Protobuf, written by hand: a varint field, a length-delimited field. */
const varintBytes = (value: number): number[] => {
  const out: number[] = [];
  let v = value;
  do {
    const low = v % 128;
    v = Math.floor(v / 128);
    out.push(v > 0 ? low | 0x80 : low);
  } while (v > 0);
  return out;
};
export const pb = {
  varint: (n: number, value: number): Uint8Array => Uint8Array.from([...varintBytes(n * 8), ...varintBytes(value)]),
  bytes: (n: number, value: Uint8Array | string): Uint8Array => {
    const body = typeof value === 'string' ? new TextEncoder().encode(value) : value;
    return Uint8Array.from([...varintBytes(n * 8 + 2), ...varintBytes(body.length), ...body]);
  },
  join: (...parts: Uint8Array[]): Uint8Array => Uint8Array.from(parts.flatMap((p) => [...p])),
};
const pbTime = (ms: number): Uint8Array => pb.join(pb.varint(1, Math.floor(ms / 1000)), pb.varint(2, (ms % 1000) * 1_000_000));

export interface AntigravityCall extends Tokens {
  /** Output is split into thinking and reply; `output` is their stored total. */
  thinking?: number;
  /** The response id, which a step row can carry too. */
  id?: string;
  /** When the call ran, written on the row itself (older builds only). */
  at?: number;
  /** When the call's step ran, for rows without a time of their own. */
  stepAt?: number;
  model?: string;
}

/** A conversation database. Throws on a Node without SQLite (before 22.5). */
export function writeAntigravityDb(file: string, calls: AntigravityCall[], options: { started?: number } = {}): string {
  if (!sqlite) throw new Error('This Node has no SQLite');
  mkdirSync(dirname(file), { recursive: true });
  const db = new sqlite.DatabaseSync(file);
  db.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB); CREATE TABLE trajectory_metadata_blob (data BLOB);');
  const gen = db.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)');
  const step = db.prepare('INSERT INTO steps (idx, step_type, status, metadata) VALUES (?, 1, 3, ?)');
  calls.forEach((c, i) => {
    const thinking = c.thinking ?? 0;
    const usage = pb.join(
      pb.varint(1, 1018),
      pb.varint(2, c.input),
      pb.varint(3, c.output),
      pb.varint(4, c.cacheWrite ?? 0),
      pb.varint(5, c.cacheRead ?? 0),
      pb.varint(9, thinking),
      pb.varint(10, c.output - thinking),
      ...(c.id ? [pb.bytes(11, c.id)] : []),
    );
    const chat = pb.join(
      pb.bytes(4, usage),
      ...(c.at ? [pb.bytes(9, pb.bytes(4, pbTime(c.at)))] : []),
      pb.bytes(19, 'gemini-pro-default'),
      ...(c.model ? [pb.bytes(21, c.model)] : []),
      // Prompt text the reader must never look at.
      pb.bytes(30, 'secret prompt text'),
    );
    gen.run(i, pb.join(pb.bytes(1, chat), pb.bytes(4, `cascade:${c.id ?? i}`)));
    if (c.stepAt) step.run(i, pb.join(pb.bytes(1, pbTime(c.stepAt)), pb.bytes(9, usage)));
  });
  if (options.started) db.prepare('INSERT INTO trajectory_metadata_blob (data) VALUES (?)').run(pb.bytes(2, pbTime(options.started)));
  db.close();
  return file;
}

// --- Gemini CLI ---

export const geminiReply = (id: string, timestamp: string, t: Tokens & { thoughts?: number; tool?: number }, model = 'gemini-3-pro') => ({
  id,
  timestamp,
  type: 'gemini',
  content: 'secret reply text',
  model,
  // `input` is the whole prompt, cached part included.
  tokens: { input: t.input + (t.cacheRead ?? 0), output: t.output, cached: t.cacheRead ?? 0, thoughts: t.thoughts ?? 0, tool: t.tool ?? 0, total: t.input + (t.cacheRead ?? 0) + t.output + (t.thoughts ?? 0) + (t.tool ?? 0) },
});

/** A chat, in the older whole-file JSON shape or the newer JSON-lines one. */
export function writeGeminiChat(tmpDir: string, project: string, session: string, startTime: string, messages: object[], format: 'json' | 'jsonl' = 'jsonl'): string {
  const file = join(tmpDir, project, 'chats', `session-${session}.${format}`);
  const header = { sessionId: session, projectHash: project, startTime, lastUpdated: startTime };
  if (format === 'json') return write(file, JSON.stringify({ ...header, messages }));
  return write(file, [header, ...messages].map((m) => `${JSON.stringify(m)}\n`).join(''));
}

// --- WorkBuddy ---

export const workbuddyRequest = (id: string, timestamp: number, t: Tokens, model = 'deepseek-v4.1-flash', type: 'message' | 'function_call' = 'message') => ({
  type,
  ...(type === 'message' ? { role: 'assistant', content: [{ type: 'output_text', text: 'secret reply text' }] } : { name: 'read_file', callId: `call-${id}`, arguments: '{"path":"secret.txt"}' }),
  timestamp,
  providerData: {
    messageId: id,
    model,
    // `prompt_tokens` is the whole prompt, cached part included.
    rawUsage: {
      prompt_tokens: t.input + (t.cacheRead ?? 0),
      completion_tokens: t.output,
      total_tokens: t.input + (t.cacheRead ?? 0) + t.output,
      prompt_cache_hit_tokens: t.cacheRead ?? 0,
      prompt_cache_miss_tokens: t.input,
      credit: 1.5,
    },
  },
});

export function writeWorkbuddyLog(projectsDir: string, project: string, session: string, rows: object[]): string {
  return write(join(projectsDir, project, `${session}.jsonl`), [{ type: 'session-meta', timestamp: 0, sessionId: session }, ...rows].map((r) => `${JSON.stringify(r)}\n`).join(''));
}
