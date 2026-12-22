import { compact, fmt, pct } from './format.ts';
import type { Skipped } from './ai/common.ts';
import { PROJECT_LINK } from './render/qr.ts';
import type { AiStyleId } from './ai.ts';
import type { WorkKind } from './ai/work.ts';
import type { CommitType, FunFact, Holiday, PersonaId, Wrapped } from './stats.ts';

export type Lang = 'en' | 'zh';

export interface Persona {
  emoji: string;
  name: string;
  desc: (w: Wrapped) => string;
}

/** The four stretches of a day the rhythm page asks you to guess between. */
export type Daypart = 'morning' | 'afternoon' | 'evening' | 'night';

export interface Strings {
  htmlLang: string;
  weekdays: string[];
  months: string[];
  date: (isoDate: string) => string;
  hour: (h: number) => string;

  hello: (name: string, year: number) => string;
  /** The opening page's hook: a few of the year's numbers, before any page explains them. */
  teaser: (w: Wrapped) => string;
  /** The guess before the rhythm page gives its answer. */
  guessQuestion: string;
  dayparts: Record<Daypart, string>;
  guessRight: string;
  guessWrong: string;
  guessSkip: string;
  scroll: string;
  commitsLabel: (n: number) => string;
  commitsSub: (repos: number, days: number) => string;
  showedUp: (pct: number) => string;
  linesTitle: string;
  added: string;
  deleted: string;
  pages: (n: string) => string;
  heatTitle: string;
  streak: string;
  days: (n: number) => string;
  busiest: string;
  commitsN: (n: number) => string;
  rhythmTitle: string;
  peakHour: (h: string) => string;
  peakLabel: string;
  peakDay: (d: string) => string;
  peakMonth: (m: string) => string;
  momentsTitle: string;
  first: string;
  last: string;
  latest: string;
  biggest: string;
  linesN: (n: string) => string;
  langTitle: string;
  reposTitle: string;
  wordsTitle: string;
  fixes: (n: number, pct: number) => string;
  avgLen: (n: number) => string;
  funTitle: string;
  /** A fun fact as a big headline and the line under it. */
  fun: (f: FunFact) => { big: string; line: string };
  holidays: Record<Holiday, string>;
  personaIntro: string;
  alsoYou: string;
  shareTitle: string;
  formats: { wide: string; square: string; story: string };
  downloadPng: string;
  downloadSvg: string;
  copyText: string;
  copied: string;
  copyImage: string;
  shareButton: string;
  postOnX: string;
  /** After the image is copied for a post: what to do with it. */
  pasteHint: string;
  /** Beside the command and QR code on share images. */
  makeYours: string;
  readmeHint: string;
  footer: string;
  shareText: (w: Wrapped) => string;

  cardTitle: (year: number) => string;
  cardCommits: string;
  cardAdded: string;
  cardDays: string;
  cardStreak: string;
  cardVs: (pct: number, year: number, partial: boolean) => string;
  vsYear: (pct: number, year: number, partial: boolean) => string;
  lastYearStreak: (n: number, partial: boolean) => string;

  tokens: (n: number) => string;
  tokensLabel: string;
  aiTitle: string;
  aiSub: (sessions: number, days: number) => string;
  aiTools: string;
  aiModels: string;
  aiBusiest: (date: string, tokens: string) => string;
  aiPerCommit: (tokens: string) => string;
  aiNote: string;
  cardTokens: string;
  readingAi: string;
  /** Logs left out because this Node.js can't read their format. */
  aiSkipped: Record<Skipped, string>;
  terminalAi: string;
  aiStyleIntro: string;
  aiBreakdownTitle: string;
  music: string;
  typesTitle: string;
  iAm: string;
  topRepos: string;
  cardTypes: string;
  myAiStyle: string;
  styles: { poster: string; data: string };
  types: Record<CommitType, string>;
  wordsCloud: string;
  summaryTitle: (year: number) => string;
  shareHint: string;
  soundHint: string;
  monthsTitle: string;
  weekdaysTitle: string;
  linesMix: string;
  net: (n: number) => string;
  less: string;
  more: string;
  aiCache: (pct: number) => string;
  aiStyles: Record<AiStyleId, { emoji: string; name: string; short: string; desc: string }>;

  searching: (roots: string) => string;
  found: (names: string[]) => string;
  scanning: (repos: number) => string;
  noRepos: (roots: string) => string;
  noReposAnywhere: string;
  noGit: string;
  scanTimeout: (root: string) => string;
  repoTimeout: (names: string[]) => string;
  noCommits: (year: number, who: string) => string;
  foundAuthors: string;
  tryAuthor: string;
  youAre: string;
  report: string;
  card: string;
  topLanguages: string;

  personas: Record<PersonaId, Persona>;
  /** One line of proof under the personality on a poster, in the first person. */
  punchlines: Record<PersonaId, (w: Wrapped) => string>;
  /** The number a personality's badge is built around, and what it counts. Picked to sit
   *  beside the punchline rather than repeat it where the data allows. */
  figures: Record<PersonaId, (w: Wrapped) => [value: string, label: string]>;
  /** The label under the token count on an AI style's badge. */
  tokensFigure: string;

  /** Titles for the lists on an AI-only poster and card. */
  myTools: string;
  aiMonths: string;
  cardSessions: string;
  /** What the AI was used for, from the kinds of files it handled. */
  workTitle: string;
  /** The same, in the first person, for a poster. */
  myWork: string;
  workKinds: Record<WorkKind, string>;
  workLeads: Record<WorkKind, string>;
  workNote: string;
  /** A year's tokens as so many copies of a very long novel. */
  scaleTitle: string;
  scaleAbout: (n: string) => string;
  scaleUnit: string;
  scaleSub: string;
  aiOnlyNote: string;
  nothingFound: string;
}

const activeLanguages = (w: Wrapped): number => w.languages.filter((l) => l.share >= 0.05).length;
const morningShare = (w: Wrapped): number => w.byHour.slice(5, 9).reduce((a, b) => a + b, 0) / w.commits;
/** The figures on badges: 14:00, 2,148, 1.2M. */
const clock = (h: number): string => `${String(h).padStart(2, '0')}:00`;
const count = (n: number): string => (n >= 100_000 ? compact(n) : fmt(n));
/** The earliest hour anyone would call morning (from 4 AM) that saw a commit. */
const earliest = (w: Wrapped): number => {
  const h = w.byHour.findIndex((n, hour) => hour >= 4 && n > 0);
  return h < 0 ? w.peakHour : h;
};
const weekendCommits = (w: Wrapped): number => Math.round(w.weekendShare * w.commits);

/** +32% / −12%, with a real minus sign. */
const signed = (p: number): string => `${p >= 0 ? '+' : '−'}${Math.abs(p)}%`;

/** Large numbers the Chinese way: 8,600, 3.2 万, 12.4 亿. */
const zhNumber = (n: number): string => {
  if (n >= 1e8) return `${parseFloat((n / 1e8).toFixed(1))} 亿`;
  if (n >= 1e4) return `${parseFloat((n / 1e4).toFixed(1))} 万`;
  return fmt(n);
};

/** The first few names, then a count of the rest. */
const listNames = (names: string[], more: (n: number) => string, shown = 8): string =>
  names.length <= shown ? names.join(', ') : `${names.slice(0, shown).join(', ')} ${more(names.length - shown)}`;

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const en: Strings = {
  htmlLang: 'en',
  weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  months: EN_MONTHS,
  date: (d) => `${EN_MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}`,
  hour: (h) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`,

  hello: (name, year) => `${name}, here's your ${year} coding recap`,
  teaser: (w) =>
    [
      `${w.activeDays === 1 ? '1 day' : `${fmt(w.activeDays)} days`} of code.`,
      w.longestStreak.days >= 3 ? `A ${fmt(w.longestStreak.days)}-day streak.` : '',
      w.latestNight ? `One commit at ${w.latestNight.time}.` : '',
    ]
      .filter(Boolean)
      .join(' '),
  guessQuestion: 'Take a guess: when do you commit the most?',
  dayparts: { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Late night' },
  guessRight: 'Good guess. You know yourself.',
  guessWrong: 'Not quite.',
  guessSkip: 'Or tap anywhere else to see the answer.',
  scroll: 'Tap or press → to begin',
  commitsLabel: (n) => (n === 1 ? 'commit' : 'commits'),
  commitsSub: (repos, days) => `across ${fmt(repos)} ${repos === 1 ? 'repo' : 'repos'}, on ${days === 1 ? '1 day' : `${fmt(days)} different days`}`,
  showedUp: (p) => `You showed up on ${p}% of the days this year.`,
  linesTitle: 'Lines of code',
  added: 'added',
  deleted: 'deleted',
  pages: (n) => `Printed out, that's about ${n} pages of code.`,
  heatTitle: 'Your year, day by day',
  streak: 'Longest streak',
  days: (n) => `${fmt(n)} ${n === 1 ? 'day' : 'days'}`,
  busiest: 'Busiest day',
  commitsN: (n) => `${fmt(n)} ${n === 1 ? 'commit' : 'commits'}`,
  rhythmTitle: 'When you code',
  peakHour: (h) => `You peak at ${h}.`,
  peakLabel: 'Peak hour',
  peakDay: (d) => `${d} is your power day.`,
  peakMonth: (m) => `${m} was your biggest month.`,
  momentsTitle: 'Moments',
  first: 'First commit of the year',
  last: 'Most recent commit',
  latest: 'Latest-night commit',
  biggest: 'Biggest commit',
  linesN: (n) => `${n} ${n === '1' ? 'line' : 'lines'}`,
  langTitle: 'Your languages',
  reposTitle: 'Where you spent your time',
  wordsTitle: 'In your own words',
  fixes: (n, p) => `${fmt(n)} commits (${p}%) were fixes.`,
  avgLen: (n) => `Your average commit message is ${n} characters long.`,
  funTitle: 'Things you might not have noticed',
  fun: (f) => {
    switch (f.id) {
      case 'fridayNight': return { big: fmt(f.n), line: 'commits after 6 PM on a Friday. Bold.' };
      case 'reverts': return { big: fmt(f.n), line: 'reverts. Some code was written to be taken back.' };
      case 'typos': return { big: fmt(f.n), line: 'commits just to fix typos.' };
      case 'wip': return { big: fmt(f.n), line: 'commits called "wip". Still in progress?' };
      case 'tiny': return { big: fmt(f.n), line: 'commit messages of three characters or fewer. Concise.' };
      case 'fixStreak': return { big: fmt(f.n), line: `fixes in a row on ${en.date(f.date)}. The first one didn't take.` };
      case 'session': return { big: `${Math.floor(f.n / 60)}h ${f.n % 60}m`, line: `your longest session, on ${en.date(f.date)}: ${fmt(f.commits)} commits without a real break.` };
      case 'holiday': return { big: fmt(f.n), line: `${f.n === 1 ? 'commit' : 'commits'} on ${en.holidays[f.holiday]}. Hope it was worth it.` };
      case 'emoji': return { big: f.emoji, line: `your favourite commit emoji, used ${fmt(f.n)} times.` };
    }
  },
  holidays: {
    newYear: "New Year's Day", valentine: "Valentine's Day", aprilFools: "April Fools' Day", halloween: 'Halloween',
    christmasEve: 'Christmas Eve', christmas: 'Christmas Day', newYearsEve: "New Year's Eve",
  },
  personaIntro: 'Your coding personality is…',
  alsoYou: 'Also spotted:',
  shareTitle: 'Share your year',
  formats: { wide: 'Wide', square: 'Square', story: 'Story' },
  downloadPng: 'Download PNG',
  downloadSvg: 'Download SVG',
  copyText: 'Copy caption',
  copied: 'Copied!',
  copyImage: 'Copy image',
  shareButton: 'Share…',
  postOnX: 'Post on X',
  pasteHint: 'Image copied. Paste it into your post.',
  makeYours: 'Make yours',
  readmeHint: 'Put the card on your GitHub profile: commit the SVG and add this to your README.',
  footer: 'Generated locally by Commitale. Nothing left your machine.',
  shareText: (w) => {
    const p = en.personas[w.personas[0]];
    return `My ${w.year} coding recap: ${fmt(w.commits)} commits, +${compact(w.added)} lines, ` +
      `a ${w.longestStreak.days}-day streak. I'm ${p.emoji} ${p.name}. Get yours: npx commitale · ${PROJECT_LINK}`;
  },

  cardTitle: (year) => `My ${year} coding recap`,
  cardCommits: 'commits',
  cardAdded: 'lines added',
  cardDays: 'active days',
  cardStreak: 'day coding streak',
  cardVs: (p, y, partial) => (partial ? `${signed(p)} YoY` : `${signed(p)} vs ${y}`),
  vsYear: (p, y, partial) => (partial ? `${signed(p)} vs the same time last year` : `${signed(p)} vs ${y}`),
  lastYearStreak: (n, partial) => `${partial ? 'This time last year' : 'Last year'}: ${fmt(n)} ${n === 1 ? 'day' : 'days'}`,

  tokens: (n) => compact(n),
  tokensLabel: 'tokens',
  aiTitle: 'Your year with AI',
  aiSub: (sessions, days) => `across ${fmt(sessions)} ${sessions === 1 ? 'session' : 'sessions'}, on ${fmt(days)} ${days === 1 ? 'day' : 'days'}`,
  aiTools: 'By tool',
  aiModels: 'Top models',
  aiBusiest: (date, tokens) => `Your biggest AI day was ${date}: ${tokens} tokens.`,
  aiPerCommit: (tokens) => `That's about ${tokens} tokens per commit.`,
  aiNote: 'Includes cached tokens. Read on your machine from usage counts and file types only, never your prompts, file names or contents.',
  cardTokens: 'AI tokens',
  readingAi: 'Reading usage counts from your AI tools’ logs…',
  aiSkipped: {
    zstd: 'DeepSeek Harness logs are compressed, and reading them needs Node.js 22.15 or newer. They were left out of your AI numbers.',
    sqlite: 'Antigravity keeps its usage in databases, and reading them needs Node.js 22.5 or newer. They were left out of your AI numbers.',
  },
  terminalAi: 'AI usage',
  aiStyleIntro: 'Your AI style',
  aiBreakdownTitle: 'Where the tokens went',
  music: 'Music',
  typesTitle: 'What you committed',
  iAm: "When coding, I'm",
  topRepos: 'Top repos',
  cardTypes: 'What I shipped',
  myAiStyle: 'My AI style',
  styles: { poster: 'Poster', data: 'Stats' },
  types: { feature: 'Features', fix: 'Fixes', refactor: 'Refactors', docs: 'Docs', test: 'Tests', chore: 'Chores', other: 'Other' },
  wordsCloud: 'Words you used most',
  summaryTitle: (y) => `That was your ${y}`,
  shareHint: 'Pick a size, then download it or copy the caption.',
  soundHint: 'Best with sound on',
  monthsTitle: 'Commits by month',
  weekdaysTitle: 'By weekday',
  linesMix: 'Added vs deleted',
  net: (n) => `Net ${n >= 0 ? '+' : '−'}${fmt(Math.abs(n))} lines`,
  less: 'Less',
  more: 'More',
  aiCache: (p) => `${p}% of them were cache reads: the AI re-reading your conversation on every step, which is why the number is so big.`,
  aiStyles: {
    spotChecker: { emoji: '🔍', name: 'The Spot Checker', short: 'Spot Checker', desc: 'You ask AI the odd question and write most of the code yourself.' },
    pairProgrammer: { emoji: '🤝', name: 'The Pair Programmer', short: 'Pair Coder', desc: 'You and the AI take turns at the keyboard.' },
    navigator: { emoji: '🧭', name: 'The Navigator', short: 'Navigator', desc: 'You set the direction, the AI drives.' },
    delegator: { emoji: '🎩', name: 'The Delegator', short: 'Delegator', desc: 'You describe it, the AI ships it.' },
    vibeCoder: { emoji: '🌊', name: 'The Vibe Coder', short: 'Vibe Coder', desc: 'You bring the vibe, the AI brings the code.' },
  },

  searching: (roots) => `Looking for git repositories in ${roots}…`,
  found: (names) =>
    `Found ${names.length} ${names.length === 1 ? 'repository' : 'repositories'}: ${listNames(names, (more) => `and ${more} more`)}`,
  scanning: (n) => `Reading ${n} ${n === 1 ? 'repository' : 'repositories'}…`,
  noRepos: (roots) => `No git repositories found under ${roots}. Point Commitale at a folder with your projects, e.g. npx commitale ~/code`,
  noGit: "Commitale needs git, but it isn't installed or isn't on your PATH. Install it from https://git-scm.com, then open a new terminal.",
  scanTimeout: (root) => `Stopped scanning ${root} early because it was slow. Name a folder to scan it fully.`,
  repoTimeout: (names) => `Skipped ${names.length} ${names.length === 1 ? 'repository' : 'repositories'} that took over 2 minutes to read: ${names.join(', ')}`,
  noReposAnywhere:
    'No git repositories found in your home folder or on your drives. Point Commitale at your projects folder, e.g. npx commitale D:\\projects',
  noCommits: (year, who) => `No commits by ${who} in ${year}.`,
  foundAuthors: 'Authors found in these repos:',
  tryAuthor: 'Pick yours with --author <email>, or use --all-authors for a team report.',
  myTools: 'My AI tools',
  aiMonths: 'Tokens by month',
  cardSessions: 'AI sessions',
  workTitle: 'What you used AI for',
  myWork: 'What I use AI for',
  workKinds: { code: 'Code', writing: 'Writing', data: 'Data', media: 'Video and audio', design: 'Images' },
  workLeads: { code: 'Mostly code.', writing: 'Mostly writing.', data: 'Mostly data.', media: 'Mostly video and audio.', design: 'Mostly images and design.' },
  workNote: 'From the kinds of files Claude Code and Codex handled for you. Only file extensions are read, never names or contents.',
  scaleTitle: 'That is a lot of words',
  scaleAbout: (n) => `≈ ${n}`,
  scaleUnit: 'copies of War and Peace',
  scaleSub: 'At about 780,000 tokens a copy. Most of it is the AI rereading your conversation at every step.',
  aiOnlyNote: 'No commits of yours were found, so this report is about your year with AI tools.',
  nothingFound: 'Nothing to report yet: no git repositories and no AI tool logs were found on this machine. If your projects are somewhere unusual, name the folder, e.g. npx commitale D:\\projects',
  youAre: 'You are',
  report: 'Report',
  card: 'Share card',
  topLanguages: 'Top languages',

  figures: {
    nightOwl: (w) => (w.latestNight ? [w.latestNight.time, 'LATEST COMMIT'] : [`${pct(w.nightShare)}%`, 'AFTER 10 PM']),
    earlyBird: (w) => [clock(earliest(w)), 'EARLIEST START'],
    weekendWarrior: (w) => [count(weekendCommits(w)), 'WEEKEND COMMITS'],
    marathoner: (w) => [fmt(w.longestStreak.days), 'DAYS IN A ROW'],
    bugHunter: (w) => [count(w.fixCommits), 'FIXES'],
    cleaner: (w) => [`−${compact(w.deleted)}`, 'LINES DELETED'],
    polyglot: (w) => [String(activeLanguages(w)), 'LANGUAGES'],
    nineToFive: (w) => [clock(w.peakHour), 'PEAK HOUR'],
    builder: (w) => [count(w.commits), 'COMMITS'],
  },
  tokensFigure: 'AI TOKENS',
  punchlines: {
    nightOwl: (w) => `${pct(w.nightShare)}% of my commits landed between 10 PM and 5 AM`,
    earlyBird: (w) => `${pct(morningShare(w))}% of my commits landed before 9 AM`,
    weekendWarrior: (w) => `${pct(w.weekendShare)}% of my commits landed on weekends`,
    marathoner: (w) => `I committed ${w.longestStreak.days} days in a row`,
    bugHunter: (w) => `${pct(w.fixCommits / w.commits)}% of my commits were fixes`,
    cleaner: (w) => `I deleted ${compact(w.deleted - w.added)} more lines than I wrote`,
    polyglot: (w) => `I coded in ${activeLanguages(w)} languages this year`,
    nineToFive: (w) => `${fmt(w.activeDays)} days of coding, mostly 9 to 6`,
    builder: (w) => `I coded on ${fmt(w.activeDays)} days this year`,
  },
  personas: {
    nightOwl: {
      emoji: '🦉',
      name: 'The Night Owl',
      desc: (w) => `${pct(w.nightShare)}% of your commits landed between 10 PM and 5 AM. Your best ideas show up after dark.`,
    },
    earlyBird: {
      emoji: '🌅',
      name: 'The Early Bird',
      desc: () => 'You ship before standup. The coffee is still hot when your first commit lands.',
    },
    weekendWarrior: {
      emoji: '⚔️',
      name: 'The Weekend Warrior',
      desc: (w) => `${pct(w.weekendShare)}% of your commits happened on weekends. Side projects fear you.`,
    },
    marathoner: {
      emoji: '🏃',
      name: 'The Marathoner',
      desc: (w) => `${w.longestStreak.days} days in a row. Consistency is your superpower.`,
    },
    bugHunter: {
      emoji: '🐛',
      name: 'The Bug Hunter',
      desc: (w) => `${pct(w.fixCommits / w.commits)}% of your commits were fixes. Someone has to keep the lights on.`,
    },
    cleaner: {
      emoji: '🧹',
      name: 'The Cleaner',
      desc: () => 'You deleted more code than you wrote. The best code is no code.',
    },
    polyglot: {
      emoji: '🌍',
      name: 'The Polyglot',
      desc: (w) => `${activeLanguages(w)} languages in serious rotation. You don't pick sides.`,
    },
    nineToFive: {
      emoji: '💼',
      name: 'The Professional',
      desc: () => 'Weekdays, office hours, clean commits. Work-life balance: unlocked.',
    },
    builder: {
      emoji: '🧱',
      name: 'The Steady Builder',
      desc: () => 'Commit by commit, day by day, you built something real this year.',
    },
  },
};

const zh: Strings = {
  htmlLang: 'zh-CN',
  weekdays: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
  months: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  date: (d) => `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日`,
  hour: (h) => `${h}:00`,

  hello: (name, year) => `${name}，这是你的 ${year} Coding 年度报告`,
  teaser: (w) =>
    [`${fmt(w.activeDays)} 天在写代码。`, w.longestStreak.days >= 3 ? `最长连续 ${fmt(w.longestStreak.days)} 天。` : '', w.latestNight ? `还有一次提交在 ${w.latestNight.time}。` : ''].join(''),
  guessQuestion: '猜一猜：你最常在什么时候提交？',
  dayparts: { morning: '早上', afternoon: '下午', evening: '晚上', night: '深夜' },
  guessRight: '猜对了，你很了解自己。',
  guessWrong: '没猜对。',
  guessSkip: '也可以点别处直接看答案。',
  scroll: '点击或按 → 开始',
  commitsLabel: () => '次提交',
  commitsSub: (repos, days) => `分布在 ${fmt(repos)} 个仓库，共 ${fmt(days)} 天`,
  showedUp: (p) => `今年有 ${p}% 的日子里，你都写了代码。`,
  linesTitle: '代码行数',
  added: '新增',
  deleted: '删除',
  pages: (n) => `如果打印出来，大约有 ${n} 页纸。`,
  heatTitle: '你的一年，每一天',
  streak: '最长连续提交',
  days: (n) => `${fmt(n)} 天`,
  busiest: '最忙的一天',
  commitsN: (n) => `${fmt(n)} 次提交`,
  rhythmTitle: '你什么时候写代码',
  peakHour: (h) => `你最活跃的时间是 ${h}。`,
  peakLabel: '最活跃时段',
  peakDay: (d) => `${d}是你的高产日。`,
  peakMonth: (m) => `${m}是你最忙的月份。`,
  momentsTitle: '难忘时刻',
  first: '年度第一次提交',
  last: '最近一次提交',
  latest: '最晚的一次提交',
  biggest: '最大的一次提交',
  linesN: (n) => `${n} 行`,
  langTitle: '你的编程语言',
  reposTitle: '你的时间花在了哪里',
  wordsTitle: '你的提交信息',
  fixes: (n, p) => `${fmt(n)} 次提交（${p}%）是在修 bug。`,
  avgLen: (n) => `你的提交信息平均 ${n} 个字符。`,
  funTitle: '你可能没注意到的',
  fun: (f) => {
    switch (f.id) {
      case 'fridayNight': return { big: fmt(f.n), line: '次提交发生在周五下班后。勇气可嘉。' };
      case 'reverts': return { big: fmt(f.n), line: '次回滚。有些代码，写出来就是为了撤回。' };
      case 'typos': return { big: fmt(f.n), line: '次提交只为修错别字。' };
      case 'wip': return { big: fmt(f.n), line: '次提交叫 wip。现在做完了吗？' };
      case 'tiny': return { big: fmt(f.n), line: '条提交信息不超过三个字。言简意赅。' };
      case 'fixStreak': return { big: fmt(f.n), line: `次连续 fix（${zh.date(f.date)}）。第一次没修好。` };
      case 'session': return { big: `${Math.floor(f.n / 60)}小时${f.n % 60}分`, line: `最长的一次连续 Coding（${zh.date(f.date)}），${fmt(f.commits)} 次提交几乎没停。` };
      case 'holiday': return { big: fmt(f.n), line: `次提交发生在${zh.holidays[f.holiday]}。希望值得。` };
      case 'emoji': return { big: f.emoji, line: `你最爱用的提交 emoji，用了 ${fmt(f.n)} 次。` };
    }
  },
  holidays: {
    newYear: '元旦', valentine: '情人节', aprilFools: '愚人节', halloween: '万圣节',
    christmasEve: '平安夜', christmas: '圣诞节', newYearsEve: '跨年夜',
  },
  personaIntro: '你的编程人格是……',
  alsoYou: '你还是：',
  shareTitle: '分享你的年度报告',
  formats: { wide: '横版', square: '方形', story: '竖版' },
  downloadPng: '下载 PNG',
  downloadSvg: '下载 SVG',
  copyText: '复制文案',
  copied: '已复制！',
  copyImage: '复制图片',
  shareButton: '分享…',
  postOnX: '发到 X',
  pasteHint: '图片已复制，粘贴到帖子里即可。',
  makeYours: '生成你的',
  readmeHint: '把卡片放到 GitHub 主页：提交这个 SVG，然后把下面这行加进 README。',
  footer: '由 Commitale 在本地生成，数据没有离开你的电脑。',
  shareText: (w) => {
    const p = zh.personas[w.personas[0]];
    return `我的 ${w.year} Coding 年度报告：${fmt(w.commits)} 次提交，新增 ${compact(w.added)} 行代码，` +
      `最长连续 ${w.longestStreak.days} 天。我是 ${p.emoji} ${p.name}！生成你的：npx commitale · ${PROJECT_LINK}`;
  },

  cardTitle: (year) => `我的 ${year} Coding 年度报告`,
  cardCommits: '次提交',
  cardAdded: '行新增代码',
  cardDays: '天活跃',
  cardStreak: '天连续 Coding',
  cardVs: (p, y, partial) => (partial ? `同比 ${signed(p)}` : `较 ${y} 年 ${signed(p)}`),
  vsYear: (p, y, partial) => `比${partial ? '去年同期' : ` ${y} 年`}${p >= 0 ? '多' : '少'} ${Math.abs(p)}%`,
  lastYearStreak: (n, partial) => `${partial ? '去年同期' : '去年'}：${fmt(n)} 天`,

  tokens: (n) => zhNumber(n),
  tokensLabel: 'token',
  aiTitle: '你和 AI 的这一年',
  aiSub: (sessions, days) => `共 ${fmt(sessions)} 个会话，${fmt(days)} 天在和 AI 一起做事`,
  aiTools: '按工具',
  aiModels: '最常用的模型',
  aiBusiest: (date, tokens) => `用 AI 最多的一天是 ${date}，消耗了 ${tokens} token。`,
  aiPerCommit: (tokens) => `平均每次提交消耗约 ${tokens} token。`,
  aiNote: '包含缓存 token。只在你的电脑上读取用量数字和文件类型，不读取提示词、文件名和内容。',
  cardTokens: 'AI token',
  readingAi: '正在读取 AI 工具记录中的用量数字……',
  aiSkipped: {
    zstd: 'DeepSeek Harness 的记录是压缩过的，需要 Node.js 22.15 或更新的版本才能读取，这次没有计入 AI 用量。',
    sqlite: 'Antigravity 的用量存在数据库里，需要 Node.js 22.5 或更新的版本才能读取，这次没有计入 AI 用量。',
  },
  terminalAi: 'AI 用量',
  aiStyleIntro: '你的 AI 搭档类型',
  aiBreakdownTitle: 'token 都花在了哪里',
  music: '音乐',
  typesTitle: '你都提交了什么',
  iAm: 'Coding 时，我是',
  topRepos: '最常提交的仓库',
  cardTypes: '我都提交了什么',
  myAiStyle: '我的 AI 搭档类型',
  styles: { poster: '海报', data: '数据' },
  types: { feature: '新功能', fix: '修 bug', refactor: '重构', docs: '文档', test: '测试', chore: '杂项', other: '其他' },
  wordsCloud: '最常用的词',
  summaryTitle: (y) => `这就是你的 ${y}`,
  shareHint: '选一个尺寸，下载图片或复制分享文案。',
  soundHint: '建议打开声音',
  monthsTitle: '每月提交',
  weekdaysTitle: '按星期',
  linesMix: '新增与删除',
  net: (n) => `净${n >= 0 ? '增' : '减'} ${fmt(Math.abs(n))} 行`,
  less: '少',
  more: '多',
  aiCache: (p) => `其中 ${p}% 是缓存读取：AI 每走一步都要重读一遍你们的对话，所以数字才这么大。`,
  aiStyles: {
    spotChecker: { emoji: '🔍', name: '点到为止', short: '点到为止', desc: 'AI 偶尔问一问，代码主要自己写。' },
    pairProgrammer: { emoji: '🤝', name: '结对搭档', short: '结对搭档', desc: '你和 AI 轮流握键盘。' },
    navigator: { emoji: '🧭', name: '领航员', short: '领航员', desc: '你指方向，AI 开车。' },
    delegator: { emoji: '🎩', name: '甩手掌柜', short: '甩手掌柜', desc: '你提需求，AI 交付。' },
    vibeCoder: { emoji: '🌊', name: 'Vibe Coder', short: 'Vibe Coder', desc: '你负责感觉，AI 负责代码。' },
  },

  searching: (roots) => `正在 ${roots} 中查找 git 仓库……`,
  found: (names) => `找到 ${names.length} 个仓库：${listNames(names, (more) => `等 ${more} 个`)}`,
  scanning: (n) => `正在读取 ${n} 个仓库……`,
  noRepos: (roots) => `在 ${roots} 下没有找到 git 仓库。请指定存放项目的目录，例如 npx commitale ~/code`,
  noGit: 'Commitale 需要 git，但没有检测到（可能没安装，或不在 PATH 里）。请从 https://git-scm.com 安装，然后重新打开终端。',
  scanTimeout: (root) => `${root} 扫描太慢，已提前停止。可以直接指定文件夹来完整扫描。`,
  repoTimeout: (names) => `有 ${names.length} 个仓库读取超过 2 分钟，已跳过：${names.join('、')}`,
  noReposAnywhere: '在你的用户目录和各个磁盘上都没有找到 git 仓库。请指定存放项目的目录，例如 npx commitale D:\\projects',
  noCommits: (year, who) => `${year} 年没有找到 ${who} 的提交。`,
  foundAuthors: '这些仓库里的作者：',
  tryAuthor: '用 --author <邮箱> 指定你自己，或用 --all-authors 生成团队报告。',
  myTools: '我用的 AI 工具',
  aiMonths: '每月 token',
  cardSessions: '个 AI 会话',
  workTitle: '你用 AI 做了什么',
  myWork: '我用 AI 做什么',
  workKinds: { code: '写代码', writing: '写文档', data: '处理数据', media: '音视频', design: '图片和设计' },
  workLeads: { code: '主要在写代码。', writing: '主要在写文档。', data: '主要在处理数据。', media: '主要在做音视频。', design: '主要在做图片和设计。' },
  workNote: '根据 Claude Code 和 Codex 帮你处理过的文件类型统计。只读取扩展名，不读文件名和内容。',
  scaleTitle: '这是多少字',
  scaleAbout: (n) => `≈ ${n}`,
  scaleUnit: '部《战争与和平》',
  scaleSub: '按一部约 78 万 token 估算。其中大部分是 AI 每走一步都重读一遍你们的对话。',
  aiOnlyNote: '没有找到你的 git 提交，这份报告讲的是你和 AI 工具的这一年。',
  nothingFound: '暂时没有可以总结的内容：这台电脑上没有找到 git 仓库，也没有找到 AI 工具的记录。如果项目放在不常见的位置，请指定目录，例如 npx commitale D:\\projects',
  youAre: '你是',
  report: '报告',
  card: '分享卡片',
  topLanguages: '常用语言',

  figures: {
    nightOwl: (w) => (w.latestNight ? [w.latestNight.time, '最晚一次提交'] : [`${pct(w.nightShare)}%`, '夜间提交']),
    earlyBird: (w) => [clock(earliest(w)), '最早开工'],
    weekendWarrior: (w) => [count(weekendCommits(w)), '周末提交'],
    marathoner: (w) => [fmt(w.longestStreak.days), '天连续提交'],
    bugHunter: (w) => [count(w.fixCommits), '次修复'],
    cleaner: (w) => [`−${compact(w.deleted)}`, '删掉的行数'],
    polyglot: (w) => [String(activeLanguages(w)), '种语言'],
    nineToFive: (w) => [clock(w.peakHour), '最常提交的时段'],
    builder: (w) => [count(w.commits), '次提交'],
  },
  tokensFigure: 'AI TOKENS',
  punchlines: {
    nightOwl: (w) => `${pct(w.nightShare)}% 的提交在晚上 10 点到凌晨 5 点之间`,
    earlyBird: (w) => `${pct(morningShare(w))}% 的提交在早上 9 点之前`,
    weekendWarrior: (w) => `${pct(w.weekendShare)}% 的提交发生在周末`,
    marathoner: (w) => `连续 ${w.longestStreak.days} 天，每天都有提交`,
    bugHunter: (w) => `${pct(w.fixCommits / w.commits)}% 的提交都在修 bug`,
    cleaner: (w) => `删掉的代码比写的还多 ${compact(w.deleted - w.added)} 行`,
    polyglot: (w) => `今年用 ${activeLanguages(w)} 种语言写了代码`,
    nineToFive: (w) => `${fmt(w.activeDays)} 天 Coding，大多在朝九晚六`,
    builder: (w) => `今年有 ${fmt(w.activeDays)} 天在 Coding`,
  },
  personas: {
    nightOwl: {
      emoji: '🦉',
      name: '夜猫子',
      desc: (w) => `${pct(w.nightShare)}% 的提交发生在晚上 10 点到凌晨 5 点之间。你的灵感总在天黑后出现。`,
    },
    earlyBird: {
      emoji: '🌅',
      name: '早起鸟',
      desc: () => '站会还没开，你的代码已经提交了。咖啡都还是热的。',
    },
    weekendWarrior: {
      emoji: '⚔️',
      name: '周末战士',
      desc: (w) => `${pct(w.weekendShare)}% 的提交发生在周末。副业项目都怕你。`,
    },
    marathoner: {
      emoji: '🏃',
      name: '马拉松选手',
      desc: (w) => `连续 ${w.longestStreak.days} 天提交代码。坚持就是你的超能力。`,
    },
    bugHunter: {
      emoji: '🐛',
      name: '捉虫猎人',
      desc: (w) => `${pct(w.fixCommits / w.commits)}% 的提交都是在修 bug。总得有人守护线上稳定。`,
    },
    cleaner: {
      emoji: '🧹',
      name: '代码清洁工',
      desc: () => '你删的代码比写的还多。最好的代码就是没有代码。',
    },
    polyglot: {
      emoji: '🌍',
      name: '多语言玩家',
      desc: (w) => `今年认真用了 ${activeLanguages(w)} 种语言。你从不站队。`,
    },
    nineToFive: {
      emoji: '💼',
      name: '准点打工人',
      desc: () => '工作日、上班时间、干净的提交。工作生活平衡大师。',
    },
    builder: {
      emoji: '🧱',
      name: '稳健建造者',
      desc: () => '一次提交接着一次提交，你今年踏踏实实地造出了东西。',
    },
  },
};

const hoursWith = (w: Wrapped): number => w.ai?.hours || 1;
const morningHours = (w: Wrapped): number => w.byHour.slice(5, 9).reduce((a, b) => a + b, 0) / hoursWith(w);

/**
 * The words for a year told from AI usage alone (see aiYear() in stats.ts): wherever the
 * report spoke of commits, it speaks of time spent with AI, in hours and days.
 */
const AI_ONLY: Record<Lang, (t: Strings) => Partial<Strings>> = {
  en: (t) => ({
    hello: (name, year) => `${name}, here's your ${year} with AI`,
    teaser: (w) =>
      [
        `${w.activeDays === 1 ? '1 day' : `${fmt(w.activeDays)} days`} with AI.`,
        w.longestStreak.days >= 3 ? `A ${fmt(w.longestStreak.days)}-day streak.` : '',
        w.latestNight ? `One night that ran to ${w.latestNight.time}.` : '',
      ]
        .filter(Boolean)
        .join(' '),
    guessQuestion: 'Take a guess: when do you use AI the most?',
    busiest: 'Longest day',
    commitsN: (n) => `${fmt(n)} ${n === 1 ? 'hour' : 'hours'}`,
    rhythmTitle: 'When you work with AI',
    latest: 'Latest night',
    personaIntro: 'Your personality is…',
    shareText: (w) => {
      const p = t.personas[w.personas[0]];
      return `My ${w.year} with AI: ${t.tokens(w.ai!.tokens)} tokens over ${fmt(w.activeDays)} days, ` +
        `a ${w.longestStreak.days}-day streak. I'm ${p.emoji} ${p.name}. Get yours: npx commitale · ${PROJECT_LINK}`;
    },
    cardTitle: (year) => `My ${year} with AI`,
    cardDays: 'days with AI',
    cardStreak: 'day streak',
    iAm: "Working with AI, I'm",
    aiStyles: {
      ...t.aiStyles,
      spotChecker: { ...t.aiStyles.spotChecker, desc: 'You ask AI the odd question and do most of the work yourself.' },
      pairProgrammer: { ...t.aiStyles.pairProgrammer, name: 'The Co-Pilot', short: 'Co-Pilot', desc: 'You and the AI take turns.' },
      vibeCoder: { ...t.aiStyles.vibeCoder, name: 'Pure Vibes', short: 'Pure Vibes', desc: 'You bring the vibe, the AI does the work.' },
    },
    figures: {
      ...t.figures,
      nightOwl: (w) => (w.latestNight ? [w.latestNight.time, 'LATEST NIGHT'] : [`${pct(w.nightShare)}%`, 'AFTER 10 PM']),
      earlyBird: (w) => [clock(earliest(w)), 'EARLIEST START'],
      weekendWarrior: (w) => [`${pct(w.weekendShare)}%`, 'ON WEEKENDS'],
      marathoner: (w) => [fmt(w.longestStreak.days), 'DAYS IN A ROW'],
      nineToFive: (w) => [clock(w.peakHour), 'PEAK HOUR'],
      builder: (w) => [fmt(w.activeDays), 'DAYS WITH AI'],
    },
    punchlines: {
      ...t.punchlines,
      nightOwl: (w) => `${pct(w.nightShare)}% of my time with AI was between 10 PM and 5 AM`,
      earlyBird: (w) => `${pct(morningHours(w))}% of my time with AI was before 9 AM`,
      weekendWarrior: (w) => `${pct(w.weekendShare)}% of my time with AI was on weekends`,
      marathoner: (w) => `I worked with AI ${w.longestStreak.days} days in a row`,
      nineToFive: (w) => `${fmt(w.activeDays)} days with AI, mostly 9 to 6`,
      builder: (w) => `I worked with AI on ${fmt(w.activeDays)} days this year`,
    },
    personas: {
      ...t.personas,
      nightOwl: { ...t.personas.nightOwl, desc: (w) => `${pct(w.nightShare)}% of your time with AI was between 10 PM and 5 AM. Your best ideas show up after dark.` },
      earlyBird: { ...t.personas.earlyBird, desc: () => 'You and the AI are at it before most people are up. The coffee is still hot.' },
      weekendWarrior: { ...t.personas.weekendWarrior, desc: (w) => `${pct(w.weekendShare)}% of your time with AI was on weekends. Side projects fear you.` },
      marathoner: { ...t.personas.marathoner, desc: (w) => `${w.longestStreak.days} days in a row. Consistency is your superpower.` },
      nineToFive: { ...t.personas.nineToFive, desc: () => 'Weekdays, office hours, done by six. Work-life balance: unlocked.' },
      builder: { ...t.personas.builder, desc: () => 'Day by day, you and the AI made something real this year.' },
    },
  }),
  zh: (t) => ({
    hello: (name, year) => `${name}，这是你的 ${year} AI 年度报告`,
    teaser: (w) =>
      [`${fmt(w.activeDays)} 天在和 AI 一起做事。`, w.longestStreak.days >= 3 ? `最长连续 ${fmt(w.longestStreak.days)} 天。` : '', w.latestNight ? `还有一晚忙到 ${w.latestNight.time}。` : ''].join(''),
    guessQuestion: '猜一猜：你最常在什么时候用 AI？',
    streak: '最长连续使用',
    busiest: '用得最久的一天',
    commitsN: (n) => `${fmt(n)} 个小时`,
    rhythmTitle: '你什么时候在用 AI',
    latest: '最晚的一次',
    personaIntro: '你的年度人格是……',
    shareText: (w) => {
      const p = t.personas[w.personas[0]];
      return `我的 ${w.year} AI 年度报告：和 AI 一起用了 ${t.tokens(w.ai!.tokens)} token，共 ${fmt(w.activeDays)} 天，` +
        `最长连续 ${w.longestStreak.days} 天。我是 ${p.emoji} ${p.name}！生成你的：npx commitale · ${PROJECT_LINK}`;
    },
    cardTitle: (year) => `我的 ${year} AI 年度报告`,
    cardDays: '天在用 AI',
    cardStreak: '天连续使用',
    iAm: '和 AI 共事时，我是',
    aiStyles: {
      ...t.aiStyles,
      spotChecker: { ...t.aiStyles.spotChecker, desc: 'AI 偶尔问一问，事情主要自己做。' },
      pairProgrammer: { ...t.aiStyles.pairProgrammer, name: '黄金搭档', short: '黄金搭档', desc: '你和 AI 一人一半。' },
      vibeCoder: { ...t.aiStyles.vibeCoder, name: '全凭感觉', short: '全凭感觉', desc: '你负责感觉，AI 负责干活。' },
    },
    figures: {
      ...t.figures,
      nightOwl: (w) => (w.latestNight ? [w.latestNight.time, '最晚的一次'] : [`${pct(w.nightShare)}%`, '在深夜']),
      earlyBird: (w) => [clock(earliest(w)), '最早开工'],
      weekendWarrior: (w) => [`${pct(w.weekendShare)}%`, '在周末'],
      marathoner: (w) => [fmt(w.longestStreak.days), '天连续使用'],
      nineToFive: (w) => [clock(w.peakHour), '最常用的时段'],
      builder: (w) => [fmt(w.activeDays), '天在用 AI'],
    },
    punchlines: {
      ...t.punchlines,
      nightOwl: (w) => `${pct(w.nightShare)}% 的 AI 使用时间在晚上 10 点到凌晨 5 点之间`,
      earlyBird: (w) => `${pct(morningHours(w))}% 的 AI 使用时间在早上 9 点之前`,
      weekendWarrior: (w) => `${pct(w.weekendShare)}% 的 AI 使用时间在周末`,
      marathoner: (w) => `连续 ${w.longestStreak.days} 天，每天都在用 AI`,
      nineToFive: (w) => `${fmt(w.activeDays)} 天在用 AI，大多在朝九晚六`,
      builder: (w) => `今年有 ${fmt(w.activeDays)} 天在用 AI`,
    },
    personas: {
      ...t.personas,
      nightOwl: { ...t.personas.nightOwl, desc: (w) => `${pct(w.nightShare)}% 的 AI 使用时间在晚上 10 点到凌晨 5 点之间。你的灵感总在天黑后出现。` },
      earlyBird: { ...t.personas.earlyBird, desc: () => '别人还没醒，你已经和 AI 忙上了。咖啡都还是热的。' },
      weekendWarrior: { ...t.personas.weekendWarrior, desc: (w) => `${pct(w.weekendShare)}% 的 AI 使用时间在周末。自己的项目都怕你。` },
      marathoner: { ...t.personas.marathoner, desc: (w) => `连续 ${w.longestStreak.days} 天都在用 AI。坚持就是你的超能力。` },
      nineToFive: { ...t.personas.nineToFive, desc: () => '工作日、上班时间、准点收工。工作生活平衡大师。' },
      builder: { ...t.personas.builder, desc: () => '一天接着一天，你今年和 AI 踏踏实实地做出了东西。' },
    },
  }),
};

/** The strings for a report: the usual ones, or the AI-only wording when the year has no commits. */
export function stringsFor(lang: Lang, w: { aiOnly?: true }): Strings {
  const t = strings(lang);
  return w.aiOnly ? { ...t, ...AI_ONLY[lang](t) } : t;
}

export function strings(lang: Lang): Strings {
  return lang === 'zh' ? zh : en;
}

export function detectLang(): Lang {
  const env = process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || '';
  const locale = env || Intl.DateTimeFormat().resolvedOptions().locale;
  return locale.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}
