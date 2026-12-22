#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { aiStyle, hasAiSources, readAiUsage, type AiStats } from './ai.ts';
import type { Skipped } from './ai/common.ts';
import { gitConfig, hasGit, readCommits, repoRoot } from './git.ts';
import { detectLang, strings, stringsFor, type Lang, type Strings } from './i18n.ts';
import { renderCard } from './render/card.ts';
import { renderPoster } from './render/poster.ts';
import { renderHtml } from './render/html.ts';
import { renderTerminal } from './render/terminal.ts';
import { expandHome, findRepos, searchRoots, withCurrent } from './scan.ts';
import { aiYear, computeStats, type Wrapped } from './stats.ts';
import type { Commit } from './types.ts';

const HELP = `
  commitale: your year in code, and with AI

  Usage
    npx commitale [folders...]

  Finds your git repositories and builds a year-in-review report from your
  commits and your AI tools' usage. No commits? The report is about your year
  with AI instead. Everything runs locally; nothing is uploaded.

  With no folders, it finds every repository in your home folder (and on
  your other drives on Windows), wherever you run it from. Name a folder to
  wrap only what is in it: "npx commitale ." for the project you're in.

  Options
    -y, --year <year>      Year to wrap (default: this year; last year in January)
    -a, --author <id>      Your email or name; repeat for several identities
                           (default: your git config user.email and user.name)
        --all-authors      Count everyone's commits, for a team report
        --name <name>      Name shown on the report
    -d, --depth <n>        How many folder levels to search for repos (default: 3)
    -o, --out <dir>        Where to write the report and card (default: .)
        --lang <en|zh>     Report language (default: from your locale)
        --anonymize        Hide repo names and commit messages
        --json             Print the stats as JSON and write nothing
        --no-open          Don't open the report in a browser
        --no-ai            Skip the AI pages (token counts and file types from
                           Claude Code, Codex, DeepSeek Harness, Antigravity,
                           Gemini CLI and WorkBuddy; prompts, file names and
                           contents are never read)
        --ai-only          Leave git out: a report on your year with AI tools
    -h, --help             Show this help
    -v, --version          Show the version

  Examples
    npx commitale
    npx commitale .
    npx commitale ~/code
    npx commitale ~/work ~/side-projects --author me@work.com --author me@home.dev
    npx commitale . --all-authors --name "Team Rocket"
`;

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      year: { type: 'string', short: 'y' },
      author: { type: 'string', short: 'a', multiple: true },
      'all-authors': { type: 'boolean' },
      name: { type: 'string' },
      depth: { type: 'string', short: 'd' },
      out: { type: 'string', short: 'o' },
      lang: { type: 'string' },
      anonymize: { type: 'boolean' },
      json: { type: 'boolean' },
      'no-open': { type: 'boolean' },
      'no-ai': { type: 'boolean' },
      'ai-only': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });

  if (values.help) {
    console.log(HELP);
    return 0;
  }
  if (values.version) {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    console.log(pkg.version);
    return 0;
  }

  const now = new Date();
  const year = values.year ? Number(values.year) : now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  if (!Number.isInteger(year) || year < 1970 || year > 2100) return fail(`Invalid --year: ${values.year}`);
  const depth = values.depth ? Number(values.depth) : 3;
  if (!Number.isInteger(depth) || depth < 0) return fail(`Invalid --depth: ${values.depth}`);
  const lang: Lang = values.lang === 'zh' || values.lang === 'en' ? values.lang : detectLang();
  const t = strings(lang);
  // Without git, or without commits, the year can still be told from AI usage.
  const git = !values['ai-only'] && (await hasGit());
  if (!git && !values['ai-only'] && positionals.length > 0) return fail(t.noGit);

  let repos: string[] = [];
  if (!git) {
    // Nothing to search.
  } else if (positionals.length > 0) {
    const roots = positionals.map(expandHome);
    repos = await findRepos(roots, depth);
    if (repos.length === 0) {
      // Run from inside a repo's subfolder: use the repo it belongs to.
      const tops = await Promise.all(roots.map(repoRoot));
      repos = [...new Set(tops.filter((r): r is string => Boolean(r)))];
    }
    if (repos.length === 0) return fail(t.noRepos(roots.map((r) => resolve(r)).join(', ')));
  } else {
    repos = await findDefaultRepos(depth, t);
  }

  const reading = repos.length > 0 ? progressLine(t.scanning(repos.length), repos.length) : { tick: () => {}, end: () => {} };
  const slow: string[] = [];
  const seen = new Set<string>();
  const all: Commit[] = [];
  // Last year too, for the year-over-year comparison.
  const perRepo = await mapLimit(repos, 8, (repo) =>
    readCommits(repo, year, year - 1)
      .catch((error: { killed?: boolean }) => {
        if (error?.killed) slow.push(basename(repo));
        return [];
      })
      .finally(reading.tick),
  );
  reading.end();
  if (slow.length > 0) process.stderr.write(`${t.repoTimeout(slow)}\n`);
  for (const commits of perRepo) {
    for (const c of commits) {
      // The same commit shows up in forks and clones; count it once.
      if (seen.has(c.hash)) continue;
      seen.add(c.hash);
      all.push(c);
    }
  }

  const allAuthors = Boolean(values['all-authors']);
  const ids = new Set((values.author ?? []).map((a) => a.toLowerCase()));
  const globalName = git ? await gitConfig('user.name') : undefined;
  if (!allAuthors && ids.size === 0) {
    const perRepo = await mapLimit(repos, 8, async (repo) => [await gitConfig('user.email', repo), await gitConfig('user.name', repo)]);
    for (const id of [await gitConfig('user.email'), globalName, ...perRepo.flat()]) if (id) ids.add(id.toLowerCase());
  }
  const isMine = (c: Commit): boolean => allAuthors || ids.has(c.authorEmail) || ids.has(c.authorName.toLowerCase());
  const thisYear = all.filter((c) => c.date.startsWith(`${year}-`));
  const mine = thisYear.filter(isMine);
  // While this year is still running, compare with the same stretch of last year,
  // not all twelve months of it.
  const partial = year === now.getFullYear();
  const cutoff = `${year - 1}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const mineBefore = all.filter(
    (c) => c.date.startsWith(`${year - 1}-`) && (!partial || c.date <= cutoff) && isMine(c),
  );

  const readAi = async (): Promise<AiStats | undefined> => {
    if (values['no-ai'] || !hasAiSources()) return undefined;
    let line: ReturnType<typeof progressLine> | undefined;
    const skipped = new Set<Skipped>();
    const ai = await readAiUsage({
      skipped: (why) => skipped.add(why),
      year,
      cutoff: partial ? cutoff : undefined,
      progress: (total) => {
        line ??= progressLine(t.readingAi, total);
        line.tick();
      },
    });
    line?.end();
    for (const why of skipped) console.error(t.aiSkipped[why]);
    return ai;
  };

  // No commits of yours: the year with AI tools, when there was one.
  const ai = mine.length === 0 ? await readAi() : undefined;
  if (mine.length === 0 && !ai) {
    // Someone who asked for no AI pages is here for their commits: say what stands in the way of those.
    if (!git) return fail(values['no-ai'] && !values['ai-only'] ? t.noGit : t.nothingFound);
    if (repos.length === 0) return fail(values['no-ai'] ? t.noReposAnywhere : t.nothingFound);
  }
  if (mine.length === 0 && repos.length > 0) {
    console.error(t.noCommits(year, ids.size ? [...ids].join(', ') : '?'));
    if (thisYear.length > 0) {
      const counts = new Map<string, number>();
      for (const c of thisYear) {
        const key = `${c.authorName} <${c.authorEmail}>`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      console.error(`\n${t.foundAuthors}`);
      for (const [who, n] of [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8)) {
        console.error(`  ${String(n).padStart(6)}  ${who}`);
      }
      console.error(`\n${t.tryAuthor}`);
    }
    if (!ai) return 1;
  }

  let wrapped: Wrapped;
  if (ai) {
    console.error(t.aiOnlyNote);
    wrapped = aiYear(ai, { year, name: values.name ?? globalName ?? userInfo().username });
    ai.style = aiStyle(wrapped);
  } else {
    const name =
      values.name ??
      (allAuthors ? basename(resolve(expandHome(positionals[0] ?? '.'))) : (globalName ?? mine[mine.length - 1].authorName));
    wrapped = computeStats(mine, { year, name, anonymize: values.anonymize });
    if (mineBefore.length > 0) {
      const before = computeStats(mineBefore, { year: year - 1, name });
      wrapped.previous = {
        year: year - 1,
        commits: before.commits,
        added: before.added,
        activeDays: before.activeDays,
        longestStreak: before.longestStreak.days,
        partial,
      };
    }
    wrapped.ai = await readAi();
    if (wrapped.ai) wrapped.ai.style = aiStyle(wrapped);
  }

  // An AI-only year has its own wording: hours with AI where the report spoke of commits.
  const words = stringsFor(lang, wrapped);

  if (values.json) {
    console.log(JSON.stringify(wrapped, null, 2));
    return 0;
  }

  const outDir = resolve(values.out ?? '.');
  mkdirSync(outDir, { recursive: true });
  const each = (render: typeof renderCard) => ({
    wide: render(wrapped, words, 'wide'),
    square: render(wrapped, words, 'square'),
    story: render(wrapped, words, 'story'),
  });
  const cards = { poster: each(renderPoster), data: each(renderCard) };
  const files = {
    html: join(outDir, `commitale-${year}.html`),
    svg: join(outDir, `commitale-${year}.svg`),
  };
  // The file on disk is the stats card (it reads well in a README) and stands alone, font included.
  writeFileSync(files.svg, renderCard(wrapped, words, 'wide', { embedFont: true }));
  writeFileSync(files.html, renderHtml(wrapped, words, cards));
  console.log(renderTerminal(wrapped, words, files));

  if (!values['no-open'] && !process.env.CI && process.stdout.isTTY) openInBrowser(files.html);
  return 0;
}

/**
 * With no folder given: every repository in the likely places on this machine (home
 * folder, other drives), wherever the command is run from. A year in review is about all
 * your work, and a terminal is as likely to be open inside one project as anywhere. The
 * project you're in is added if the search didn't reach it.
 */
async function findDefaultRepos(depth: number, t: Strings): Promise<string[]> {
  const roots = await searchRoots();
  process.stderr.write(`${t.searching(roots.join(', '))}\n`);
  const [found, here] = await Promise.all([
    findRepos(roots, depth, {
      timeLimitMs: 20_000,
      onTimeout: (root) => process.stderr.write(`${t.scanTimeout(root)}\n`),
    }),
    repoRoot('.'),
  ]);
  const repos = withCurrent(found, here, homedir());
  if (repos.length > 0) process.stderr.write(`${t.found(repos.map((r) => basename(r)))}\n`);
  return repos;
}

/**
 * "Reading 13 repositories… 7/13", redrawn in place in a terminal; when output is
 * piped, just the label, once.
 */
function progressLine(label: string, total: number): { tick: () => void; end: () => void } {
  const tty = Boolean(process.stderr.isTTY);
  let done = 0;
  const draw = (): void => {
    if (tty) process.stderr.write(`\r${label} ${done}/${total}`);
  };
  if (!tty) process.stderr.write(`${label}\n`);
  draw();
  return {
    tick: () => {
      done++;
      draw();
    },
    end: () => {
      if (tty) process.stderr.write('\n');
    },
  };
}

function fail(message: string): number {
  console.error(message);
  return 1;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function openInBrowser(file: string): void {
  const [command, args] =
    process.platform === 'win32'
      ? ['cmd', ['/c', 'start', '""', `"${file}"`]]
      : process.platform === 'darwin'
        ? ['open', [file]]
        : ['xdg-open', [file]];
  const child = spawn(command, args, { stdio: 'ignore', detached: true, windowsVerbatimArguments: true });
  child.on('error', () => {});
  child.unref();
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
