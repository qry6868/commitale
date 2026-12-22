import { readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { lines, localDate, modelName, num, parse, text, type Usage } from './common.ts';

/**
 * WorkBuddy (Tencent) appends each session to `projects/<project>/<session>.jsonl`. The
 * lines that end a model request, a `message` or a `function_call`, carry what the
 * provider reported in `providerData.rawUsage`, in the OpenAI shape: `prompt_tokens`
 * counts the whole prompt, cached part included. `providerData.messageId` names the
 * request, so one that is logged twice counts once.
 */
export function workbuddyLogs(projectsDir: string, since: number): string[] {
  const found: string[] = [];
  for (const project of list(projectsDir)) {
    // Session logs sit directly in the project folder; subfolders hold tool output.
    for (const name of list(join(projectsDir, project))) {
      if (!name.endsWith('.jsonl')) continue;
      const path = join(projectsDir, project, name);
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

export async function readWorkbuddy(file: string, out: Usage[], seen: Set<string>): Promise<void> {
  const fallback = basename(file, '.jsonl');
  let row = 0;
  for await (const line of lines(file)) {
    row++;
    if (!line.includes('"providerData"') || !line.includes('sage"')) continue;
    const o = parse(line);
    const data = o?.providerData;
    if (!data || typeof data !== 'object') continue;
    const raw = data.rawUsage;
    const plain = data.usage;
    const prompt = raw ? num(raw.prompt_tokens) : num(plain?.inputTokens);
    const completion = raw ? num(raw.completion_tokens) : num(plain?.outputTokens);
    const total = raw ? num(raw.total_tokens) : num(plain?.totalTokens);
    if (prompt + completion + total === 0) continue;
    const when = typeof o.timestamp === 'number' || typeof o.timestamp === 'string' ? o.timestamp : undefined;
    if (when === undefined) continue;
    const cached = Math.min(prompt, raw ? num(raw.prompt_cache_hit_tokens ?? raw.prompt_tokens_details?.cached_tokens) : num(plain?.inputTokensDetails?.[0]?.cached_tokens));
    const session = text(o.sessionId) ?? fallback;
    const key = `workbuddy:${text(data.messageId) ?? `${session}#${row}`}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      tool: 'WorkBuddy',
      session,
      date: localDate(when),
      model: modelName(data.model),
      input: prompt - cached,
      // The total settles whether thinking was counted in the completion.
      output: total > prompt ? total - prompt : completion,
      cacheRead: cached,
      cacheWrite: 0,
    });
  }
}
