import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { lines, localDate, modelName, num, parse, text, type Usage } from './common.ts';

/**
 * Gemini CLI records each chat under `tmp/<project>/chats/`: older versions as one JSON
 * file holding the whole session (`messages: [...]`), newer ones as JSON lines, a header
 * and then one line per message. The model's replies (`type: "gemini"`) carry `tokens`.
 */
const MAX_JSON = 256 * 1024 * 1024;

export function geminiChats(tmpDir: string, since: number): string[] {
  const found: string[] = [];
  for (const project of list(tmpDir)) {
    const chats = join(tmpDir, project, 'chats');
    for (const name of list(chats)) {
      if (!name.endsWith('.json') && !name.endsWith('.jsonl')) continue;
      const path = join(chats, name);
      try {
        const info = statSync(path);
        if (info.isFile() && info.mtimeMs >= since) found.push(path);
      } catch {
        // Vanished or unreadable: skip it.
      }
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

export async function readGemini(file: string, out: Usage[], seen: Set<string>): Promise<void> {
  let session = basename(file).replace(/\.jsonl?$/, '');
  let started: string | undefined;
  // A line can be written again as a reply grows; the last copy of a message is the full one.
  const replies = new Map<string, any>();
  let unnamed = 0;
  const take = (record: any): void => {
    if (!record || typeof record !== 'object') return;
    if (text(record.sessionId) && record.type === undefined) {
      session = record.sessionId;
      started = text(record.startTime) ?? started;
    }
    if (record.type === 'gemini' && record.tokens && typeof record.tokens === 'object') replies.set(text(record.id) ?? `#${unnamed++}`, record);
  };

  if (file.endsWith('.jsonl')) {
    for await (const line of lines(file)) if (line.includes('"sessionId"') || line.includes('"tokens"')) take(parse(line));
  } else {
    let whole: any;
    try {
      if (statSync(file).size > MAX_JSON) return;
      whole = parse(readFileSync(file, 'utf8'));
    } catch {
      return;
    }
    if (Array.isArray(whole)) whole.forEach(take);
    else if (whole && typeof whole === 'object') {
      take({ sessionId: whole.sessionId, startTime: whole.startTime });
      if (Array.isArray(whole.messages)) whole.messages.forEach(take);
    }
  }

  for (const [id, reply] of replies) {
    const when = text(reply.timestamp) ?? started;
    if (!when) continue;
    const t = reply.tokens;
    // `input` is the whole prompt, cached part included; thinking is billed as output.
    const cached = Math.min(num(t.cached), num(t.input));
    const counts = { input: num(t.input) - cached + num(t.tool), output: num(t.output) + num(t.thoughts), cacheRead: cached, cacheWrite: 0 };
    if (counts.input + counts.output + counts.cacheRead === 0) continue;
    const key = `gemini:${session}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ tool: 'Gemini CLI', session, date: localDate(when), model: modelName(reply.model), ...counts });
  }
}
