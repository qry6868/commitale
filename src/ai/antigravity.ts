import { copyFileSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { localDate, type Skipped, type Usage } from './common.ts';
import { bytes, fields, string, varint, type Field } from './proto.ts';

/**
 * Antigravity (the app, the IDE and the `agy` CLI) keeps each conversation in a SQLite
 * database, `<app folder>/conversations/<id>.db`, with one row per model call in its
 * `gen_metadata` table. The row is a protobuf blob; only its usage counts, model name and
 * time are decoded. Older conversations are `.pb` files, which hold no readable usage.
 *
 * SQLite support is built into Node from 22.5; older ones skip these.
 */
type Sqlite = typeof import('node:sqlite');
type Db = InstanceType<Sqlite['DatabaseSync']>;

/** Conversations past this size are skipped rather than copied. */
const MAX_DB = 512 * 1024 * 1024;
/** No single call uses this many tokens: a row that says so was misread. */
const MAX_CALL = 50_000_000;

export function antigravityDbs(conversationsDir: string, since: number): string[] {
  let names: string[];
  try {
    names = readdirSync(conversationsDir);
  } catch {
    return [];
  }
  return names
    .filter((name) => name.endsWith('.db'))
    .map((name) => join(conversationsDir, name))
    .filter((path) => {
      try {
        const info = statSync(path);
        // An empty file is a conversation the app has created but not written yet.
        return info.isFile() && info.size > 0 && info.size <= MAX_DB && info.mtimeMs >= since;
      } catch {
        return false;
      }
    });
}

let loading: Promise<Sqlite | undefined> | undefined;

async function sqlite(): Promise<Sqlite | undefined> {
  // Node 22 announces that SQLite is experimental; that's noise in a report.
  const emitWarning = process.emitWarning;
  process.emitWarning = (() => undefined) as typeof process.emitWarning;
  try {
    return await import('node:sqlite');
  } catch {
    return undefined;
  } finally {
    process.emitWarning = emitWarning;
  }
}

let scratch: string | undefined;
let copies = 0;

/**
 * Reads a copy, never the database itself: opening one in place takes locks the app may
 * be waiting on and leaves `-wal` and `-shm` files in its folder.
 */
export async function readAntigravity(file: string, out: Usage[], seen: Set<string>, skip: (why: Skipped) => void): Promise<void> {
  const lib = await (loading ??= sqlite());
  if (!lib) return skip('sqlite');
  if (!scratch) {
    const dir = (scratch = mkdtempSync(join(tmpdir(), 'commitale-')));
    process.once('exit', () => rmSync(dir, { recursive: true, force: true }));
  }
  const copy = join(scratch, `${copies++}.db`);
  try {
    const modified = statSync(file).mtimeMs;
    copyFileSync(file, copy);
    try {
      // Calls the app hasn't folded into the main file yet.
      if (statSync(`${file}-wal`).size > 0) copyFileSync(`${file}-wal`, `${copy}-wal`);
    } catch {
      // No write-ahead log: nothing more to copy.
    }
    const db = new lib.DatabaseSync(copy);
    try {
      readConversation(db, basename(file, '.db'), modified, out, seen);
    } finally {
      db.close();
    }
  } catch {
    // Copied mid-write, or not a database after all: leave it out.
  } finally {
    for (const suffix of ['', '-wal', '-shm', '-journal']) rmSync(copy + suffix, { force: true });
  }
}

function readConversation(db: Db, session: string, modified: number, out: Usage[], seen: Set<string>): void {
  const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => String(row.name)));
  if (!tables.has('gen_metadata')) return;

  interface Call {
    key: string;
    id?: string;
    at?: number;
    model: string;
    counts: Pick<Usage, 'input' | 'output' | 'cacheRead' | 'cacheWrite'>;
  }
  const calls: Call[] = [];
  let model = 'unknown';
  let index = 0;
  for (const row of db.prepare('SELECT data FROM gen_metadata ORDER BY rowid').iterate()) {
    const position = index++;
    // The call: its usage (#4), when it ran (#9 → #4) and the model's name (#21) or id (#19).
    const call = fields(bytes(fields(blob(row.data)), 1));
    const usage = fields(bytes(call, 4));
    if (!call || !usage) continue;
    model = modelLabel(string(call, 21) ?? string(call, 19)) ?? model;
    const thinking = varint(usage, 9);
    const reply = varint(usage, 10);
    const outputTotal = varint(usage, 3);
    const counts = {
      input: varint(usage, 2),
      // Thinking and reply should add up to the stored total; when they don't, trust the total.
      output: outputTotal === 0 || thinking + reply === outputTotal ? thinking + reply : outputTotal,
      cacheRead: varint(usage, 5),
      cacheWrite: varint(usage, 4),
    };
    const sum = counts.input + counts.output + counts.cacheRead + counts.cacheWrite;
    if (sum === 0 || Object.values(counts).some((n) => n > MAX_CALL)) continue;
    const id = string(usage, 11);
    calls.push({ key: `agy:${id ?? `${session}:${position}`}`, id, at: timestamp(bytes(fields(bytes(call, 9)), 4)), model, counts });
  }
  if (calls.length === 0) return;

  // Newer builds don't date the call itself. Its step does, matched on the response id;
  // failing that, the conversation's start, then the file's last change.
  let fallback = modified;
  if (calls.some((c) => c.at === undefined)) {
    const steps = new Map<string, number>();
    if (tables.has('steps')) {
      for (const row of db.prepare('SELECT metadata FROM steps').iterate()) {
        const step = fields(blob(row.metadata));
        const id = string(fields(bytes(step, 9)), 11);
        const at = timestamp(bytes(step, 8) ?? bytes(step, 1));
        if (id && at !== undefined && !(steps.get(id)! <= at)) steps.set(id, at);
      }
    }
    if (tables.has('trajectory_metadata_blob')) {
      for (const row of db.prepare('SELECT data FROM trajectory_metadata_blob').iterate()) {
        fallback = timestamp(bytes(fields(blob(row.data)), 2)) ?? fallback;
        break;
      }
    }
    for (const c of calls) if (c.at === undefined && c.id) c.at = steps.get(c.id);
  }

  for (const c of calls) {
    // The same conversation can sit in two app folders; each call counts once.
    if (seen.has(c.key)) continue;
    seen.add(c.key);
    out.push({ tool: 'Antigravity', session, date: localDate(c.at ?? fallback), model: c.model, ...c.counts });
  }
}

const blob = (value: unknown): Uint8Array | undefined => (value instanceof Uint8Array ? value : undefined);

/** A google.protobuf.Timestamp (#1 seconds, #2 nanoseconds) as epoch milliseconds, when it is a believable date. */
function timestamp(message: Uint8Array | undefined): number | undefined {
  const parts: Field[] | undefined = fields(message);
  const seconds = varint(parts, 1);
  if (seconds < 1_400_000_000 || seconds * 1000 > Date.now() + 86_400_000) return undefined;
  return seconds * 1000 + Math.floor(varint(parts, 2) / 1_000_000);
}

/** "Gemini 4 Neon (High)" → "Gemini 4 Neon": effort levels are one model. */
function modelLabel(name: string | undefined): string | undefined {
  const label = name?.replace(/\s*\([^)]*\)\s*$/, '').trim();
  return label || undefined;
}
