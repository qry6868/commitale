import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createDemoAi } from '../scripts/demo.ts';
import { readAiUsage } from '../src/ai.ts';
import { kindOfPath, kindsInCommand, Work } from '../src/ai/work.ts';
import { strings, stringsFor } from '../src/i18n.ts';
import { renderCard } from '../src/render/card.ts';
import { renderHtml } from '../src/render/html.ts';
import { renderPoster } from '../src/render/poster.ts';
import { aiYear } from '../src/stats.ts';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
let dir: string;

before(() => {
  dir = mkdtempSync(join(tmpdir(), 'commitale-ai-year-'));
});
after(() => rmSync(dir, { recursive: true, force: true }));

/** A local time, written without a zone so it reads the same on every machine. */
const at = (date: string, hour: number, minute = 0) => `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000`;
const usage = { input_tokens: 100, output_tokens: 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 1000 };
const reply = (id: string, ts: string, files: string[] = []) =>
  JSON.stringify({
    type: 'assistant',
    sessionId: 's1',
    timestamp: ts,
    message: { id, model: 'claude-opus-5-5', usage, content: files.map((file, n) => ({ type: 'tool_use', id: `${id}-${n}`, name: 'Edit', input: { file_path: file } })) },
  });

function claudeLogs(name: string, lines: string[]): { claude: string[]; codex: string[] } {
  const root = join(dir, name);
  mkdirSync(join(root, 'proj'), { recursive: true });
  writeFileSync(join(root, 'proj', 'a.jsonl'), `${lines.join('\n')}\n`);
  return { claude: [root], codex: [] };
}

test('file kinds come from extensions alone', () => {
  assert.equal(kindOfPath('C:\\Users\\me\\Quarterly report.DOCX'), 'writing');
  assert.equal(kindOfPath('/home/me/app/src/index.ts'), 'code');
  assert.equal(kindOfPath('sales.xlsx'), 'data');
  assert.equal(kindOfPath('cut/final.mp4'), 'media');
  assert.equal(kindOfPath('logo.png'), 'design');
  assert.equal(kindOfPath('Makefile'), undefined);
  assert.equal(kindOfPath('notes.unknownext'), undefined);
  assert.deepEqual(kindsInCommand('ffmpeg -i in.mp4 -vf scale=1280:-2 out.mp4'), ['media']);
  // Running a script is not working on it: code is not counted from commands.
  assert.deepEqual(kindsInCommand('pandoc notes.md -o notes.docx && python chart.py data.csv'), ['writing', 'data']);
  assert.deepEqual(kindsInCommand('git status'), []);
});

test('work kinds need enough calls, and add up to one', () => {
  const work = new Work();
  for (let n = 0; n < 12; n++) work.add('2026-02-01', ['writing']);
  assert.equal(work.in(2026), undefined, 'too few calls to say anything');
  for (let n = 0; n < 4; n++) work.add('2026-02-02', ['data']);
  for (let n = 0; n < 4; n++) work.add('2026-02-03', ['media']);
  work.add('2025-02-03', ['code']); // another year
  const kinds = work.in(2026)!;
  assert.deepEqual(kinds.map((k) => k.kind), ['writing', 'data', 'media']);
  assert.equal(kinds[0].calls, 12);
  assert.ok(Math.abs(kinds.reduce((sum, k) => sum + k.share, 0) - 1) < 1e-9);
});

test('AI activity is counted in clock hours, by day, hour and weekday', async () => {
  const sources = claudeLogs('hours', [
    reply('a1', at('2026-03-02', 9, 5)), // a Monday
    reply('a2', at('2026-03-02', 9, 40)), // the same hour
    reply('a3', at('2026-03-02', 14, 0)),
    reply('a4', at('2026-03-03', 23, 30)),
    reply('a5', at('2026-03-07', 10, 0)), // a Saturday
  ]);
  const ai = (await readAiUsage({ year: 2026, sources }))!;
  assert.equal(ai.hours, 4);
  assert.deepEqual(ai.daily, { '2026-03-02': 2, '2026-03-03': 1, '2026-03-07': 1 });
  assert.equal(ai.byHour[9], 1);
  assert.equal(ai.byHour[14], 1);
  assert.equal(ai.byHour[23], 1);
  assert.equal(ai.byWeekday.reduce((a, b) => a + b, 0), 4);
  assert.equal(ai.longestStreak.days, 2);
  assert.equal(ai.latestNight?.time, '23:30');
  assert.equal(ai.work, undefined, 'no files were handled');
});

test('the files the AI handled say what it was used for, and nothing but the kind is kept', async () => {
  const lines: string[] = [];
  for (let n = 0; n < 30; n++) lines.push(reply(`w${n}`, at('2026-04-01', 10, n), [n % 3 === 0 ? `C:\\work\\secret-plan-${n}.xlsx` : `C:\\work\\secret-plan-${n}.docx`]));
  const ai = (await readAiUsage({ year: 2026, sources: claudeLogs('work', lines) }))!;
  assert.deepEqual(ai.work!.map((k) => k.kind), ['writing', 'data']);
  assert.equal(ai.work![0].calls, 20);
  assert.ok(!JSON.stringify(ai).includes('secret-plan'), 'file names never leave the reader');
});

/** Twenty-five hours of AI use on the given days and hour, as Claude Code logs. */
function yearOf(name: string, days: string[], hour: number) {
  return readAiUsage({ year: 2026, sources: claudeLogs(name, days.map((date, n) => reply(`${name}-${n}`, at(date, hour, n % 60)))) });
}
const days = (count: number, from: string, step = 1) => Array.from({ length: count }, (_, n) => {
  const day = new Date(`${from}T12:00:00`);
  day.setDate(day.getDate() + n * step);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
});

test('a year with AI alone earns a personality from when the AI was used', async () => {
  const owl = aiYear((await yearOf('owl', days(25, '2026-01-05', 3), 1))!, { year: 2026, name: 'Sam' });
  assert.equal(owl.aiOnly, true);
  assert.equal(owl.commits, 0);
  assert.equal(owl.personas[0], 'nightOwl');
  assert.equal(owl.activeDays, 25);
  assert.equal(owl.name, 'Sam');

  const bird = aiYear((await yearOf('bird', days(25, '2026-01-05', 3), 6))!, { year: 2026, name: 'Sam' });
  assert.equal(bird.personas[0], 'earlyBird');

  // Two weeks of AI every day; a day short of it is not enough.
  const runner = aiYear((await yearOf('runner', days(14, '2026-02-01'), 13))!, { year: 2026, name: 'Sam' });
  assert.equal(runner.longestStreak.days, 14);
  assert.equal(runner.personas[0], 'marathoner');
  const jogger = aiYear((await yearOf('jogger', days(13, '2026-02-01'), 13))!, { year: 2026, name: 'Sam' });
  assert.ok(!jogger.personas.includes('marathoner'));

  // Too little to read a habit from: the default.
  const few = aiYear((await yearOf('few', days(5, '2026-01-05'), 1))!, { year: 2026, name: 'Sam' });
  assert.equal(few.personas[0], 'builder');
});

test('an AI-only year renders a report, a poster and a card that never mention commits', async () => {
  const env = createDemoAi(join(dir, 'office'), 2026, new Date(2026, 11, 20), { office: true });
  const ai = (await readAiUsage({ year: 2026, sources: { claude: [join(env.CLAUDE_CONFIG_DIR, 'projects')], codex: [join(env.CODEX_HOME, 'sessions')] } }))!;
  assert.ok(ai, 'the demo logs are read');
  const w = aiYear(ai, { year: 2026, name: 'Alex' });
  assert.equal(w.personas[0], 'nineToFive');
  assert.equal(w.ai!.work![0].kind, 'writing');
  for (const lang of ['en', 'zh'] as const) {
    const t = stringsFor(lang, w);
    const poster = renderPoster(w, t, 'wide');
    const card = renderCard(w, t, 'wide');
    const each = (render: typeof renderPoster) => ({ wide: render(w, t, 'wide'), square: render(w, t, 'square'), story: render(w, t, 'story') });
    const html = renderHtml(w, t, { poster: each(renderPoster), data: each(renderCard) });
    for (const [what, out] of [['poster', poster], ['card', card]] as const) {
      assert.ok(!/commits?\b|次提交|提交/.test(out.replace(/commitale/gi, '')), `${lang} ${what} speaks of commits`);
      assert.ok(!out.includes('NaN') && !out.includes('undefined'), `${lang} ${what} has a hole in it`);
    }
    assert.ok(html.includes(t.workTitle));
    assert.ok(html.includes(t.scaleUnit));
    assert.ok(!html.includes('NaN') && !html.includes('>undefined<'));
    assert.equal((html.match(/<section class="slide/g) ?? []).length, 9);
  }
  // The usual wording is untouched for a year with commits.
  assert.equal(stringsFor('en', {}).hello('A', 2026), strings('en').hello('A', 2026));
});

function cli(env: Record<string, string>, cwd: string, ...args: string[]) {
  const none = Object.fromEntries(['CLAUDE_CONFIG_DIR', 'CODEX_HOME', 'DSH_HOME', 'ANTIGRAVITY_DATA_DIR', 'GEMINI_DATA_DIR', 'WORKBUDDY_HOME'].map((name) => [name, join(dir, 'nothing-here')]));
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env: { ...process.env, CI: '1', ...none, ...env } });
}

test('the CLI tells the year from AI usage when there are no commits, or no git at all', () => {
  const env = createDemoAi(join(dir, 'cli-ai'), 2025, undefined, { office: true });
  const empty = join(dir, 'empty');
  mkdirSync(empty, { recursive: true });

  // A project that was never committed to.
  execFileSync('git', ['init', '-q'], { cwd: empty });
  const json = cli(env, empty, '.', '--year', '2025', '--json', '--lang', 'en', '--name', 'Robin');
  assert.equal(json.status, 0, json.stderr);
  const w = JSON.parse(json.stdout);
  assert.equal(w.aiOnly, true);
  assert.equal(w.commits, 0);
  assert.equal(w.name, 'Robin');
  assert.ok(w.ai.tokens > 0 && w.ai.hours > 0);
  assert.match(json.stderr, /your year with AI tools/);

  // --ai-only leaves git out, and writes the report and the card.
  const out = join(dir, 'out');
  const written = cli(env, empty, '--ai-only', '--year', '2025', '--out', out, '--no-open', '--lang', 'zh', '--name', 'Robin');
  assert.equal(written.status, 0, written.stderr);
  assert.ok(existsSync(join(out, 'commitale-2025.svg')));
  const html = readFileSync(join(out, 'commitale-2025.html'), 'utf8');
  assert.ok(html.includes('Robin，这是你的 2025 AI 年度报告'));

  // No git on the PATH: still a report.
  const node = dirname(process.execPath);
  const noGit = cli({ ...env, PATH: node, Path: node }, empty, '--year', '2025', '--json', '--name', 'Robin');
  assert.equal(noGit.status, 0, noGit.stderr);
  assert.equal(JSON.parse(noGit.stdout).aiOnly, true);
});

test('with nothing to tell, the CLI says so', () => {
  const empty = join(dir, 'empty-2');
  mkdirSync(empty, { recursive: true });
  const result = cli({}, empty, '--ai-only', '--lang', 'en');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Nothing to report yet/);
  const skipped = cli(createDemoAi(join(dir, 'cli-ai-2'), 2025), empty, '--ai-only', '--no-ai', '--year', '2025', '--lang', 'en');
  assert.equal(skipped.status, 1);
});
