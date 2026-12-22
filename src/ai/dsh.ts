import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { lines, localDate, modelName, num, parse, text, type Skipped, type Usage } from './common.ts';
import { canReadZstd, zstdText } from './zstd.ts';

/**
 * DeepSeek Harness (dsh) keeps one log per session:
 * `sessions/<workspace>/<session>/session.v<N>.jsonl`, usually Zstandard-compressed
 * (`.zstd`). After it migrates a session to a newer format the older file stays beside
 * the new one, so only the newest generation in each folder is read.
 */
const LOG = /^session(?:\.v(\d+))?\.jsonl(\.zstd)?$/;
/** Logs past this size are skipped rather than held in memory to decompress. */
const MAX_COMPRESSED = 512 * 1024 * 1024;

export function dshLogs(sessionsDir: string, since: number): string[] {
  const found: string[] = [];
  for (const workspace of list(sessionsDir)) {
    for (const session of list(join(sessionsDir, workspace))) {
      const dir = join(sessionsDir, workspace, session);
      let newest: { path: string; version: number; mtime: number } | undefined;
      for (const name of list(dir)) {
        const match = LOG.exec(name);
        if (!match) continue;
        const path = join(dir, name);
        let mtime: number;
        try {
          const info = statSync(path);
          if (!info.isFile()) continue;
          mtime = info.mtimeMs;
        } catch {
          continue;
        }
        const version = Number(match[1] ?? 0);
        if (!newest || version > newest.version || (version === newest.version && mtime > newest.mtime)) newest = { path, version, mtime };
      }
      if (newest && newest.mtime >= since) found.push(newest.path);
    }
  }
  return found;
}

function list(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

/**
 * Three kinds of entry carry the usage a provider reported: a finished reply
 * (`assistant/message`), a failed or retried call (`assistant/attempt`, its usage in the
 * last usage chunk of its stream) and the call that summarizes a long conversation
 * (`compaction/summary`). A forked or resumed session starts with a copy of its parent's
 * log, up to `session/end-seed`; that copy belongs to the parent and is not counted again.
 */
export async function readDsh(file: string, out: Usage[], seen: Set<string>, skip: (why: Skipped) => void): Promise<void> {
  let session = basename(dirname(file));
  let copying = false;
  let model = 'unknown';

  const take = (line: string): void => {
    if (!line.includes('"session') && !line.includes('"assistant/') && !line.includes('"request/header"') && !line.includes('"compaction/summary"')) return;
    const e = parse(line);
    const type = e?.type;
    if (type === 'session') {
      session = text(e.id) ?? session;
      copying = e.isSeeded === true;
      return;
    }
    if (type === 'session/end-seed') {
      copying = false;
      return;
    }
    const data = e?.data;
    if (!data || typeof data !== 'object') return;
    if (type === 'request/header') {
      model = modelName(data.header?.config?.model) === 'unknown' ? model : modelName(data.header.config.model);
      return;
    }
    if (copying || typeof e.time !== 'number') return;

    let usage: unknown;
    let key = `${session}#${e.seq}`;
    let by = model;
    if (type === 'assistant/message') {
      usage = data.usage ?? lastUsage(data.stream);
      if (text(data.message?.id)) key = data.message.id;
      // The reply names the model that wrote it, which later attempts inherit.
      if (modelName(data.message?.source?.model) !== 'unknown') by = model = modelName(data.message.source.model);
    } else if (type === 'assistant/attempt') {
      usage = lastUsage(data.stream);
    } else if (type === 'compaction/summary') {
      usage = data.usage;
      if (text(data.compactionId)) key = `compaction:${data.compactionId}`;
      if (modelName(data.model) !== 'unknown') by = modelName(data.model);
    } else {
      return;
    }
    const u = usage as Record<string, unknown> | undefined;
    if (!u || typeof u !== 'object') return;
    const counted = { input: num(u.inputTokens), output: num(u.outputTokens), cacheRead: num(u.cacheReadTokens), cacheWrite: num(u.cacheWriteTokens) };
    // A provider that reports only a total: count it as input rather than drop it.
    if (counted.input + counted.output + counted.cacheRead + counted.cacheWrite === 0) counted.input = num(u.totalTokens);
    if (counted.input + counted.output + counted.cacheRead + counted.cacheWrite === 0) return;
    if (seen.has(`dsh:${key}`)) return;
    seen.add(`dsh:${key}`);
    out.push({ tool: 'DeepSeek Harness', session, date: localDate(e.time), model: by, ...counted });
  };

  if (!file.endsWith('.zstd')) {
    for await (const line of lines(file)) take(line);
    return;
  }
  if (!canReadZstd) return skip('zstd');
  let data: Buffer;
  try {
    if (statSync(file).size > MAX_COMPRESSED) return;
    data = readFileSync(file);
  } catch {
    return;
  }
  let rest = '';
  for (const chunk of zstdText(data)) {
    const all = rest + chunk;
    const end = all.lastIndexOf('\n');
    rest = end < 0 ? all : all.slice(end + 1);
    if (end >= 0) for (const line of all.slice(0, end).split('\n')) take(line);
  }
  // A torn last line, in a log still being written, fails to parse and is dropped.
  if (rest) take(rest);
}

/** The usage a call's stream last reported, for calls with no settled usage of their own. */
function lastUsage(stream: unknown): unknown {
  if (!Array.isArray(stream)) return undefined;
  for (let i = stream.length - 1; i >= 0; i--) {
    const entry = stream[i];
    if (entry?.type === 'chunk' && entry.chunk?.type === 'usage') return entry.chunk.usage;
  }
  return undefined;
}
