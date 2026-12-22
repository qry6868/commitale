/**
 * Builds a set of fake repositories with a year of believable history, then runs
 * commitale on them. Handy for screenshots and for trying changes without
 * pointing the tool at your own code.
 *
 *   node scripts/demo.ts [--year 2026] [--persona builder] [any commitale options]
 *
 * --persona shapes the history so that personality is what commitale finds, by its usual
 * rules. Without it you get the Night Owl.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PersonaId } from '../src/stats.ts';
import { canWriteSqlite, canWriteZstd, dsh, geminiReply, workbuddyRequest, writeAntigravityDb, writeDshLog, writeGeminiChat, writeWorkbuddyLog, type Tokens } from './ai-fixtures.ts';

export const DEMO_AUTHOR = { name: 'Alex Chen', email: 'alex@example.dev' };
const TEAMMATE = { name: 'Sam Rivera', email: 'sam@example.dev' };

const REPOS = [
  { name: 'nebula-ui', weight: 5, files: ['src/App.tsx', 'src/components/Button.tsx', 'src/components/Modal.tsx', 'src/hooks/useTheme.ts', 'src/styles/theme.css', 'src/api/client.ts', 'README.md'] },
  { name: 'pixel-forge', weight: 3, files: ['src/main.rs', 'src/render.rs', 'src/ecs/world.rs', 'src/shader.wgsl', 'Cargo.toml'] },
  { name: 'tiny-gateway', weight: 2, files: ['cmd/server/main.go', 'internal/proxy/proxy.go', 'internal/auth/jwt.go', 'deploy/k8s.yaml'] },
  { name: 'notebooks', weight: 1, files: ['analysis/churn.py', 'analysis/forecast.py', 'utils/plot.py'] },
  { name: 'dotfiles', weight: 1, files: ['zsh/aliases.zsh', 'nvim/init.lua', 'install.sh'] },
];
const VERBS = ['fix', 'fix', 'feat', 'feat', 'feat', 'refactor', 'chore', 'docs', 'perf', 'test'];
const TOPICS = ['render loop', 'auth flow', 'dark mode', 'build cache', 'error handling', 'retry logic', 'modal focus trap',
  'shader uniforms', 'rate limiter', 'flaky test', 'memory leak', 'typos', 'deps', 'CI pipeline', 'startup time', 'theme tokens'];
const FUNNY = ['fix prod please', 'wip', "it works, don't touch it", 'one more try', 'revert the revert', 'why was this ever working'];
// Weighted toward evenings and late nights: the demo user is a night owl.
const HOUR_WEIGHTS = [5, 4, 3, 1, 0.3, 0.1, 0.2, 0.5, 1, 2, 3, 3, 2, 3, 3, 3, 3, 3, 2, 3, 5, 6, 7, 6];
const DAYTIME = [0, 0, 0, 0, 0, 0, 0.2, 0.5, 1, 2, 3, 3, 2, 3, 3, 3, 3, 3, 2, 3, 3, 2, 1, 0.5];
const FEW_REPOS = [5, 1, 0, 0, 0];

/** How a year of history leans, so it earns a personality by the usual rules. */
interface Profile {
  hours: number[];
  /** The chance of committing on a weekend, and on a weekday. */
  weekend: number;
  weekday: number;
  /** A month of committing every day, in March. */
  sprint: boolean;
  verbs: string[];
  repos: number[];
  /** Lines each file starts with, written by a teammate, and how many lines a commit adds and removes. */
  seed?: number;
  churn?: { add: number; remove: number };
}

const NIGHT_OWL: Profile = { hours: HOUR_WEIGHTS, weekend: 0.45, weekday: 0.62, sprint: true, verbs: VERBS, repos: REPOS.map((r) => r.weight) };
const QUIET = { ...NIGHT_OWL, hours: DAYTIME, sprint: false };

export const PROFILES: Record<PersonaId, Profile> = {
  nightOwl: NIGHT_OWL,
  earlyBird: { ...NIGHT_OWL, hours: [0, 0, 0, 0, 0.3, 3, 5, 6, 5, 3, 2, 2, 1, 1, 1, 1, 1, 1, 0.5, 0.3, 0.2, 0.1, 0, 0] },
  weekendWarrior: { ...QUIET, weekend: 0.95, weekday: 0.25 },
  marathoner: { ...QUIET, weekend: 0.3, weekday: 0.7, sprint: true },
  bugHunter: { ...QUIET, verbs: ['fix', 'fix', 'fix', 'fix', 'fix', 'fix', 'feat', 'refactor', 'chore', 'test'] },
  cleaner: { ...QUIET, verbs: ['refactor', 'chore', 'refactor', 'fix', 'chore', 'feat'], seed: 700, churn: { add: 6, remove: 44 } },
  polyglot: { ...QUIET, repos: [3, 3, 3, 3, 2] },
  nineToFive: { ...QUIET, hours: [0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 5, 5, 3, 5, 5, 5, 4, 3, 0.4, 0.2, 0, 0, 0, 0], weekend: 0.04, weekday: 0.85, repos: FEW_REPOS },
  builder: { ...QUIET, hours: [0, 0, 0, 0, 0, 0, 0.5, 1, 1.5, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 2, 1], weekend: 0.4, weekday: 0.7, repos: FEW_REPOS },
};

export function createDemoRepos(dir: string, year: number, until = new Date(Date.UTC(year, 11, 31)), profile = NIGHT_OWL): string[] {
  const rand = mulberry32(year);
  const pick = <T>(items: T[]): T => items[Math.floor(rand() * items.length)];
  const weighted = (weights: number[]): number => {
    let r = rand() * weights.reduce((s, w) => s + w, 0);
    return weights.findIndex((w) => (r -= w) < 0);
  };

  const streams = REPOS.map(() => [] as string[]);
  const contents = REPOS.map((r) => new Map(r.files.map((f) => [f, [] as string[]])));
  if (profile.seed) {
    // Code that was already there, by someone else, for the year to clean up.
    const ident = `${TEAMMATE.name} <${TEAMMATE.email}> ${Date.UTC(year - 1, 11, 31) / 1000} +0800`;
    REPOS.forEach((_, r) => {
      streams[r].push('commit refs/heads/main', `author ${ident}`, `committer ${ident}`, data('chore: import'));
      for (const [path, lines] of contents[r]) {
        lines.push(...Array.from({ length: profile.seed! }, (_, k) => `line ${k}`));
        streams[r].push(`M 100644 inline ${path}`, data(`${lines.join('\n')}\n`));
      }
    });
  }
  const day = new Date(Date.UTC(year, 0, 1));
  const end = Math.min(until.getTime(), Date.UTC(year, 11, 31));

  for (; day.getTime() <= end; day.setUTCDate(day.getUTCDate() + 1)) {
    const month = day.getUTCMonth();
    const date = day.getUTCDate();
    const weekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
    const sprint = profile.sprint && ((month === 2 && date >= 2) || (month === 3 && date <= 9));
    const vacation = month === 7 && date >= 5 && date <= 18;
    const chance = sprint ? 1 : vacation ? 0.02 : weekend ? profile.weekend : profile.weekday;
    if (rand() > chance) continue;

    const commits = rand() < 0.03 ? 18 + Math.floor(rand() * 20) : 1 + Math.floor(-Math.log(1 - rand()) * 2.5);
    for (let i = 0; i < commits; i++) {
      const r = weighted(profile.repos);
      // The teammate stays out of the sprint so the demo user's streak is unbroken.
      const author = r === 0 && !sprint && rand() < 0.15 ? TEAMMATE : DEMO_AUTHOR;
      const hour = weighted(profile.hours);
      // Authored in UTC+8: the epoch time is eight hours before the wall clock.
      const epoch = Date.UTC(year, month, date, hour, Math.floor(rand() * 60)) / 1000 - 8 * 3600;
      const subject = rand() < 0.05 ? pick(FUNNY) : `${pick(profile.verbs)}: ${pick(TOPICS)}`;

      const ident = `${author.name} <${author.email}> ${epoch} +0800`;
      const out = streams[r];
      out.push(`commit refs/heads/main`, `author ${ident}`, `committer ${ident}`, data(subject));

      const files = contents[r];
      const touched = new Set(Array.from({ length: 1 + Math.floor(rand() * 2) }, () => pick([...files.keys()])));
      for (const path of touched) {
        const lines = files.get(path)!;
        if (profile.churn) lines.splice(Math.floor(rand() * lines.length), Math.floor(rand() * profile.churn.remove * 2));
        else if (lines.length > 220 || rand() < 0.2) lines.splice(Math.floor(rand() * lines.length), Math.floor(rand() * 40));
        const add = profile.churn ? 1 + Math.floor(rand() * profile.churn.add * 2) : 2 + Math.floor(rand() * 45);
        for (let k = 0; k < add; k++) lines.splice(Math.floor(rand() * (lines.length + 1)), 0, `line ${epoch}-${k} ${rand().toString(36).slice(2)}`);
        out.push(`M 100644 inline ${path}`, data(`${lines.join('\n')}\n`));
      }
    }
  }

  rmSync(dir, { recursive: true, force: true });
  // A repo this profile never touched has nothing to import.
  return REPOS.flatMap((repo, i) => {
    if (streams[i].length === 0) return [];
    const path = join(dir, repo.name);
    mkdirSync(path, { recursive: true });
    execFileSync('git', ['init', '-q', '-b', 'main', path]);
    execFileSync('git', ['-C', path, 'fast-import', '--quiet'], { input: `${streams[i].join('\n')}\n` });
    return path;
  });
}

/**
 * Fake logs for `year` and the year before (lighter, so the demo shows growth), in the
 * shapes the tools write: mostly Claude Code, with some Codex, DeepSeek Harness,
 * Antigravity, WorkBuddy and Gemini CLI. Returns the environment variables that point
 * Commitale at them, one for every tool, so a demo never reads your own logs.
 */
/** The kinds of files the demo's AI handles, by weight: a developer's year, and an office worker's. */
const CODER_FILES: [string, number][] = [['ts', 50], ['tsx', 8], ['py', 10], ['md', 12], ['json', 6], ['css', 5], ['csv', 4], ['png', 5]];
const OFFICE_FILES: [string, number][] = [['docx', 28], ['md', 14], ['xlsx', 18], ['csv', 8], ['pptx', 8], ['mp4', 9], ['srt', 3], ['png', 8], ['py', 4]];

export interface DemoAi {
  /** Someone who doesn't code: documents, spreadsheets and video, on weekdays in office hours (local time). */
  office?: boolean;
}

export function createDemoAi(dir: string, year: number, until = new Date(Date.UTC(year, 11, 31)), { office = false }: DemoAi = {}): Record<string, string> {
  const files = office ? OFFICE_FILES : CODER_FILES;
  const weight = files.reduce((sum, [, n]) => sum + n, 0);
  // Its own dice, so the token numbers stay as they were before files were logged.
  const pick = mulberry32(year * 31 + (office ? 1 : 0));
  const ext = (): string => {
    let at = pick() * weight;
    return (files.find(([, n]) => (at -= n) < 0) ?? files[0])[0];
  };
  const weekend = (day: Date): boolean => office && (day.getUTCDay() === 0 || day.getUTCDay() === 6) && pick() < 0.92;
  // Office hours are told on this machine's clock, so the demo reads the same in every time zone.
  const zone = office ? '' : 'Z';
  rmSync(dir, { recursive: true, force: true });
  const claudeDir = join(dir, 'claude', 'projects', 'demo');
  mkdirSync(claudeDir, { recursive: true });
  let message = 0;
  for (const y of [year - 1, year]) {
    const rand = mulberry32(y * 7);
    const scale = y === year ? 1 : 0.6;
    const end = y === year ? Math.min(until.getTime(), Date.UTC(y, 11, 31)) : Date.UTC(y, 11, 31);
    for (let day = new Date(Date.UTC(y, 0, 1)); day.getTime() <= end; day.setUTCDate(day.getUTCDate() + 1)) {
      if (rand() > 0.55 * scale + 0.1) continue;
      if (weekend(day)) continue;
      const date = day.toISOString().slice(0, 10);
      const sessions = 1 + Math.floor(rand() * 3);
      for (let s = 0; s < sessions; s++) {
        const id = `${date}-${s}`;
        const lines: string[] = [];
        const model = rand() < 0.7 ? 'claude-opus-5-5' : 'claude-sonnet-5-5';
        for (let m = 0, n = 5 + Math.floor(rand() * 25 * scale); m < n; m++) {
          const at = `${date}T${String(office ? 9 + Math.floor(rand() * 9) : 12 + Math.floor(rand() * 11)).padStart(2, '0')}:${String(Math.floor(rand() * 60)).padStart(2, '0')}:00.000${zone}`;
          const usage = {
            input_tokens: 500 + Math.floor(rand() * 4000),
            output_tokens: 200 + Math.floor(rand() * 2500),
            cache_creation_input_tokens: 1000 + Math.floor(rand() * 15000),
            cache_read_input_tokens: 20000 + Math.floor(rand() * 120000),
          };
          const content = [{ type: 'tool_use', id: `toolu_${message}`, name: 'Edit', input: { file_path: `demo/file.${ext()}` } }];
          const line = JSON.stringify({ type: 'assistant', sessionId: id, timestamp: at, requestId: `req_${message}`, message: { id: `msg_${message++}`, model, content, usage } });
          // Claude Code logs a streamed reply once per content block; the reader must count it once.
          lines.push(line, ...(rand() < 0.3 ? [line] : []));
        }
        writeFileSync(join(claudeDir, `${id}.jsonl`), `${lines.join('\n')}\n`);
      }
      if (rand() < 0.35) {
        const [yy, mm, dd] = date.split('-');
        const codexDir = join(dir, 'codex', 'sessions', yy, mm, dd);
        mkdirSync(codexDir, { recursive: true });
        const lines = [JSON.stringify({ timestamp: `${date}T09:00:00.000${zone}`, type: 'turn_context', payload: { model: 'gpt-5-codex' } })];
        const total = { input_tokens: 0, cached_input_tokens: 0, output_tokens: 0, total_tokens: 0 };
        for (let turn = 0, n = 3 + Math.floor(rand() * 12); turn < n; turn++) {
          const input = 8000 + Math.floor(rand() * 40000);
          const cached = Math.floor(input * 0.7);
          const output = 300 + Math.floor(rand() * 3000);
          total.input_tokens += input;
          total.cached_input_tokens += cached;
          total.output_tokens += output;
          total.total_tokens += input + output;
          lines.push(JSON.stringify({ timestamp: `${date}T09:${String(turn + 1).padStart(2, '0')}:00.000${zone}`, type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { ...total } } } }));
        }
        writeFileSync(join(codexDir, `rollout-${date}.jsonl`), `${lines.join('\n')}\n`);
      }
    }
  }
  // The other tools, on their own dice so the numbers above stay as they were.
  for (const y of [year - 1, year]) {
    const rand = mulberry32(y * 13);
    const scale = y === year ? 1 : 0.6;
    const end = y === year ? Math.min(until.getTime(), Date.UTC(y, 11, 31)) : Date.UTC(y, 11, 31);
    const tokens = (): Tokens => ({ input: 500 + Math.floor(rand() * 4000), output: 200 + Math.floor(rand() * 2500), cacheRead: 20000 + Math.floor(rand() * 120000) });
    for (let day = new Date(Date.UTC(y, 0, 1)); day.getTime() <= end; day.setUTCDate(day.getUTCDate() + 1)) {
      const date = day.toISOString().slice(0, 10);
      const start = office ? new Date(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 9).getTime() : day.getTime() + 13 * 3_600_000;
      const at = (n: number): number => start + (n % 9) * 3_600_000 + n * 61_000;
      const off = weekend(day);
      const calls = (max: number): number[] => Array.from({ length: 3 + Math.floor(rand() * max * scale) }, (_, n) => n);
      if (canWriteZstd && rand() < 0.3 * scale && !off) {
        writeDshLog(join(dir, 'dsh', 'sessions'), 'demo', `session-${date}`, [
          [dsh.header(`session-${date}`), dsh.request(0, 'deepseek-v4-pro'), ...calls(30).map((n) => dsh.message(n + 1, at(n), `dsh-${date}-${n}`, tokens(), rand() < 0.75 ? 'deepseek-v4-pro' : 'deepseek-flash'))],
        ]);
      }
      if (canWriteSqlite && rand() < 0.12 * scale && !off) {
        writeAntigravityDb(join(dir, 'antigravity', 'conversations', `${date}.db`), calls(14).map((n) => ({ ...tokens(), id: `agy-${date}-${n}`, at: at(n), model: 'Gemini 4 Neon (High)' })));
      }
      if (rand() < 0.1 * scale && !off) {
        writeWorkbuddyLog(join(dir, 'workbuddy', 'projects'), 'demo', date, calls(12).map((n) => workbuddyRequest(`wb-${date}-${n}`, at(n), tokens())));
      }
      if (rand() < 0.07 * scale && !off) {
        writeGeminiChat(join(dir, 'gemini', 'tmp'), 'demo', date, `${date}T13:00:00.000Z`, calls(10).map((n) => geminiReply(`g-${date}-${n}`, new Date(at(n)).toISOString(), tokens())));
      }
    }
  }
  return {
    CLAUDE_CONFIG_DIR: join(dir, 'claude'),
    CODEX_HOME: join(dir, 'codex'),
    DSH_HOME: join(dir, 'dsh'),
    ANTIGRAVITY_DATA_DIR: join(dir, 'antigravity'),
    GEMINI_DATA_DIR: join(dir, 'gemini', 'tmp'),
    WORKBUDDY_HOME: join(dir, 'workbuddy'),
  };
}

function data(text: string): string {
  return `data ${Buffer.byteLength(text)}\n${text}`;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const personaIndex = args.indexOf('--persona');
  const profile = personaIndex >= 0 ? PROFILES[args.splice(personaIndex, 2)[1] as PersonaId] : NIGHT_OWL;
  if (!profile) throw new Error(`--persona takes one of: ${Object.keys(PROFILES).join(', ')}`);
  const yearIndex = args.indexOf('--year');
  const year = yearIndex >= 0 ? Number(args[yearIndex + 1]) : new Date().getFullYear();
  const dir = join(tmpdir(), 'commitale-demo');
  rmSync(dir, { recursive: true, force: true });
  createDemoRepos(join(dir, 'this-year'), year, new Date(), profile);
  // A year of history before it, so the report has something to compare with.
  createDemoRepos(join(dir, 'last-year'), year - 1, undefined, profile);
  // --ai-only: the year of someone who doesn't code, told from their AI tools alone.
  const aiEnv = createDemoAi(join(dir, 'ai-logs'), year, new Date(), { office: args.includes('--ai-only') });
  console.error(`Demo repos and AI logs created in ${dir}`);
  const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
  // Name the year: in January commitale would otherwise wrap the year before.
  const yearArgs = yearIndex >= 0 ? [] : ['--year', String(year)];
  const result = spawnSync(process.execPath, [cli, join(dir, 'this-year'), join(dir, 'last-year'), '--author', DEMO_AUTHOR.email, '--name', DEMO_AUTHOR.name, ...yearArgs, ...args], {
    stdio: 'inherit',
    env: { ...process.env, ...aiEnv },
  });
  process.exit(result.status ?? 1);
}
