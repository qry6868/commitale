<div align="center">

# Commitale

**Your year in code and with AI, told as a story.** A Spotify Wrapped-style report for your git history and your AI tools.

One command. Every repo on your machine. Nothing leaves your computer. [No code? No git? It still works.](#dont-write-code)

[![npm](https://img.shields.io/npm/v/commitale?color=8b5cf6)](https://www.npmjs.com/package/commitale)
[![CI](https://github.com/qry6868/commitale/actions/workflows/ci.yml/badge.svg)](https://github.com/qry6868/commitale/actions/workflows/ci.yml)
![zero dependencies](https://img.shields.io/badge/dependencies-0-d946ef)
[![license](https://img.shields.io/badge/license-MIT-fb7185)](LICENSE)

English · [简体中文](docs/README.zh-CN.md)

<a href="https://qry6868.github.io/commitale/"><img src="assets/demo.gif" alt="A Commitale report playing: a headline rises word by word, a commit count fills the screen, a guess is answered, and a personality reel spins and lands, each in a different visual style." width="760"></a>

**[▶ Watch the 30-second film](https://qry6868.github.io/commitale/film.html)**, with sound.

**[▶ See a live demo](https://qry6868.github.io/commitale/)**: a full report on sample data, nothing to install. Or browse [every personality and AI style](https://qry6868.github.io/commitale/personalities.html) and what earns each one.

</div>

## Quick start

**You need:** [Node.js](https://nodejs.org) 20 or newer. Check by running `node -v`; if it says "not found", install it first. git is needed only for the parts about your commits.

1. **Open a terminal.** On macOS, open Terminal. On Windows, open PowerShell or Windows Terminal.
2. **Run it.** If npx asks `Ok to proceed? (y)`, press `y`.

   ```bash
   npx commitale
   ```

   That's all. Wherever you run it from, Commitale searches your home folder (and your other drives on Windows) for git repositories, lists what it found, and wraps them all.

   Want less? Name a folder: `npx commitale .` for just the project you're in, or `npx commitale ~/code` or `npx commitale D:\projects`.
3. **Read your year.** The report opens in your browser. Scroll through it; the last page has buttons to download your share card.

The report (`commitale-2026.html`) and card (`commitale-2026.svg`) are saved in the folder you ran the command from, so you can open them again later. Something went wrong? See [Troubleshooting](#troubleshooting).

## Don't write code?

You don't have to. If you use an AI agent for writing, spreadsheets, video or anything else, the same command gives you **your year with AI**:

```bash
npx commitale
```

When Commitale finds no commits of yours (or no git at all), it tells the year from your AI tools instead:

- **How many tokens** you and the AI went through, month by month, and roughly how many copies of *War and Peace* that is.
- **What you used AI for**: writing, data, video and audio, images or code, worked out from the kinds of files the AI handled.
- **When you work with AI**: your days, your longest run, your peak hour, your latest night.
- **A personality** from those habits (Night Owl, Early Bird, Weekend Warrior, Marathoner, Professional or Steady Builder), in its own look, with the same posters to share.

Have commits but want only this? `npx commitale --ai-only`.

It reads the [six tools listed below](#private-by-design), which keep usage logs on your computer. Chat apps that keep everything on their servers (ChatGPT, Claude or Doubao in a browser or phone app, editing apps with AI built in) leave nothing on your machine to count, so they can't be included.

<a href="https://qry6868.github.io/commitale/ai.html"><img src="assets/demo-poster-ai.svg" alt="A Commitale poster for a year with AI: working with AI, I'm The Professional, 210 days with AI mostly 9 to 6, mostly writing, 695.9M AI tokens." width="640"></a>

**[▶ See a sample AI-only report](https://qry6868.github.io/commitale/ai.html)**

## What you get

- **The big numbers.** Commits, lines added and deleted, active days, repos touched, and how they compare with last year.
- **Your year as a heatmap.** Every day, across every repo: your private work too, not just what GitHub sees.
- **Streaks and spikes.** Your longest run of consecutive days and your busiest day.
- **Your rhythm.** The hour you peak, your power weekday, your biggest month.
- **Moments.** Your first commit of the year, your latest-night commit (yes, that 3:47 AM one) and your biggest.
- **Languages and repos.** Where your time actually went.
- **Your words.** The words you reach for most in commit messages, and how many commits were fixes.
- **Things you might not have noticed.** The quirks of your year: commits after 6 PM on a Friday, fixes in a row, reverts, your longest session, commits on holidays.
- **Your AI year.** The tokens you spent across [six AI tools](#private-by-design) (Claude Code, Codex, DeepSeek Harness, Antigravity, Gemini CLI and WorkBuddy), how many sessions and days, your top models, your biggest AI day, and your [AI style](#ai-styles).
- **What you used AI for.** Code, writing, data, video and audio or images, from the kinds of files Claude Code and Codex handled for you.
- **Your coding personality.** Night Owl, Weekend Warrior, Marathoner, Bug Hunter… see [all of them](#personalities). Each one's report and poster are drawn in its own look: flat print, pop comic, oil paint, minimal or riso print.
- **A guess along the way.** Before it tells you when you commit the most, it asks.
- **A soundtrack.** Music synthesised live in your browser (no audio files) starts on your first tap, played differently for each look, with sounds for page turns, counting numbers and the reveal. The button in the corner turns it off.
- **Share cards in two styles and three sizes.** A bold poster or a stats card; wide for X, LinkedIn and your GitHub profile, square and vertical for Instagram, WeChat Moments and Xiaohongshu. The poster takes your personality's look and carries a QR code back to this project, so a screenshot is enough for someone to find it. Copy the image to paste straight into a post or chat, share it from your phone's share sheet, or download it as PNG or SVG.

<a href="https://qry6868.github.io/commitale/"><img src="assets/demo-poster.svg" alt="A Commitale poster card, My 2026 coding recap: when coding, I'm The Night Owl (38% of my commits landed between 10 PM and 5 AM), AI style The Pair Programmer, 762 commits, 1.03B AI tokens, a 41-day streak, drawn as a risograph print." width="640"></a>

It runs in your terminal too:

```
  ✦ commitale 2026  ·  Alex Chen

  762 commits  ·  across 5 repos, on 193 different days  +1% vs the same time last year
  +25,680  −16,104
  ◆ AI usage  1.03B tokens  🤝 The Pair Programmer  across 799 sessions, on 353 days · Claude Code 75%, DeepSeek Harness 16%, Antigravity 3%, Other 6%

  ·▓·░░···▒░░█▓▒█··▒·▒··░█·▒····▒·▒░░··▓░█············
  ▓▒██·▓··██▒░▒▓░█·█░··█▒·▓▒░·█·▒····█▓···▓···········
  ░█·░▓·▒░██░░░▓▓░█·▓▒·█▓·█··░·····░▒▓▒░··▓░··········
  █·░▒█▓▓▓▒░█▓░▓▒▓░█···▒·▒·▒░·██··▓··░█░·▓░·█·········
  ▓▒▒···░▓░▓░▓░▒░·▒·····░▒░··░░·█··░·▓···▒░·▒▓·········
  ··█▒····▒░░▒▓█░█··▓░░·▓·░·····▒···░░···▒···░········
  ···▓·█·▓·█▒▓▒█····░·▒█······░··········▒···█········

  Longest streak        41 days Mar 1 → Apr 10
  Busiest day           Mar 2 · 36 commits
  Peak hour             10 PM
  Latest-night commit   04:47 "docs: auth flow"

  Top languages
  TypeScript  ███████░░░░░░░░░░░░░░░░░  31%
  Rust        ███░░░░░░░░░░░░░░░░░░░░░  14%
  Go          ███░░░░░░░░░░░░░░░░░░░░░  13%

  You are 🦉 The Night Owl
```

## Private by design

Commitale reads your local repositories with `git log` and writes two files next to you: an HTML report and an SVG card. It makes **no network requests**: no telemetry, no API tokens, no uploads. The report works offline.

For the AI pages, it reads the logs your AI tools keep on your machine, and takes **only usage counts, timestamps, model names and file types** from them: never your prompts, replies, code or file names. A file the AI worked on is counted by its extension alone (`.docx`, `.mp4`, `.py`) and the rest of its path is thrown away at once. Don't want any of it? Add `--no-ai`.

| Tool | Where it looks | Notes |
| --- | --- | --- |
| Claude Code | `~/.claude/projects` | |
| Codex | `~/.codex/sessions` | |
| DeepSeek Harness | `~/.dsh/sessions` | Compressed logs need Node.js 22.15 or newer. |
| Antigravity (app, IDE and CLI) | `~/.gemini/antigravity*/conversations` | Needs Node.js 22.5 or newer. Each database is read from a temporary copy, so nothing is written beside your data. |
| Gemini CLI | `~/.gemini/tmp` | |
| WorkBuddy | `~/.workbuddy/projects` | |

On an older Node.js, the tools it can't read are left out and Commitale says so. If a tool keeps its data somewhere else, its own variable moves it: `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `DSH_HOME`, `ANTIGRAVITY_DATA_DIR` or `GEMINI_DATA_DIR`.

Support for DeepSeek Harness, Antigravity, Gemini CLI and WorkBuddy is new, and their makers don't document these files, so if a number looks off, please [open an issue](https://github.com/qry6868/commitale/issues). Some tools can't be counted: as far as we can tell, Trae encrypts its local database and Doubao Work keeps no reliable token counts on disk.

The share cards never show repo names or commit messages; only the report you keep does. Showing the report itself to someone, say about work? `--anonymize` hides them there too.

## More ways to run it

```bash
npx commitale                       # every repo it can find
npx commitale .                     # just the project you're in
npx commitale ~/code ~/work         # several folders
npx commitale ~/code --year 2025    # another year
npx commitale . --all-authors --name "Team Rocket"   # a team report
```

| Option | Description |
| --- | --- |
| `-y, --year <year>` | Year to wrap. Defaults to this year (last year during January). |
| `-a, --author <id>` | Your email or name. Repeat it for several identities. Defaults to `user.email` and `user.name` from your global and per-repo git config. |
| `--all-authors` | Count everyone's commits, for a team report. |
| `--name <name>` | Name shown on the report. |
| `-d, --depth <n>` | How many folder levels to search for repositories (default `3`). |
| `-o, --out <dir>` | Where to write the report and card (default: current folder). |
| `--lang <en\|zh>` | Report language. Defaults to your system locale. |
| `--anonymize` | Hide repo names and commit messages. |
| `--json` | Print the raw stats as JSON and write no files. |
| `--no-open` | Don't open the report in a browser. |
| `--no-ai` | Skip the AI pages. |
| `--ai-only` | Leave git out: a report on your year with AI tools. |

### Commit from more than one email?

Commitale picks up the emails configured in each repo automatically. For anything else (an old laptop, a GitHub noreply address) add them:

```bash
npx commitale ~/code -a me@work.com -a me@home.dev -a 1234+me@users.noreply.github.com
```

If nothing matches, Commitale lists the authors it found so you can pick yours.

### Put the card on your GitHub profile

<img src="assets/demo-card.svg" alt="A Commitale share card: 762 commits, 26k lines added, 1.03B AI tokens, a 41-day streak, a commit heatmap and top languages. Personality: The Night Owl. AI style: The Pair Programmer." width="600">

Commit the generated `commitale-2026.svg` to your profile repository (`<username>/<username>`) and add:

```markdown
![commitale 2026](./commitale-2026.svg)
```

## Troubleshooting

| What you see | What to do |
| --- | --- |
| `npx` is not recognized, or `command not found` | Install [Node.js](https://nodejs.org) 20 or newer, then open a new terminal window. |
| PowerShell says `npx.ps1 cannot be loaded because running scripts is disabled` | Run `npx.cmd commitale` instead. Or allow local scripts once with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |
| `No git repositories found …` | Name the folder that holds your projects, e.g. `npx commitale D:\projects`. If they sit more than 3 folders deep, add `--depth 5`. |
| `Nothing to report yet …` | Commitale found no git repositories and no logs from the [AI tools it reads](#private-by-design). If your projects are somewhere unusual, name the folder. |
| You expected commits but got a report about AI only | Commitale found none of your commits and told the year from your AI tools instead. The lines above the report say why; usually your commits use another email, so pass it with `-a you@example.com`. |
| Fewer repos than expected | Raise `--depth`. Hidden folders, `node_modules`, `vendor` and build folders are skipped on purpose. |
| `No commits by … in 2026` | Your commits use a different email. Commitale prints the authors it found; pass yours with `-a you@example.com`. |
| The browser doesn't open | Open `commitale-2026.html` from the folder where you ran the command. |

## Personalities

You get the first one that fits, plus badges for the rest. The ones based on a share of your commits need at least 20 commits in the year.

In a [report about AI alone](#dont-write-code), the same rules are applied to the hours you spent with AI instead of your commits (at least 20 hours for the ones based on a share), and the three that need code, the Bug Hunter, the Cleaner and the Polyglot, are left out.

| | Personality | You earn it when… |
| --- | --- | --- |
| 🦉 | The Night Owl | 30%+ of your commits land between 10 PM and 5 AM |
| 🌅 | The Early Bird | 20%+ of your commits land between 5 and 9 AM |
| ⚔️ | The Weekend Warrior | 35%+ of your commits happen on weekends |
| 🏃 | The Marathoner | you commit 14+ days in a row |
| 🐛 | The Bug Hunter | 30%+ of your commits are fixes |
| 🧹 | The Cleaner | you delete more code than you add (and at least 1,000 lines) |
| 🌍 | The Polyglot | 4+ programming languages each make up 5%+ of your changes (Markdown, YAML and TOML don't count) |
| 💼 | The Professional | 70%+ of your commits are on weekdays, 9 to 6 |
| 🧱 | The Steady Builder | none of the above: you just keep shipping |

## AI styles

Nearly everyone works with AI now, so the question is how much. Your AI style comes from the total tokens you spent this year. Anthropic puts the average Claude Code user at about [$13 per active day](https://code.claude.com/docs/en/costs), which works out to a few billion tokens a year, so the middle tier sits there.

| | Style | Tokens this year |
| --- | --- | --- |
| 🔍 | The Spot Checker | under 500M |
| 🤝 | The Pair Programmer | 500M to 2B |
| 🧭 | The Navigator | 2B to 10B |
| 🎩 | The Delegator | 10B to 40B |
| 🌊 | The Vibe Coder | 40B and up |

A report about AI alone calls the Pair Programmer **The Co-Pilot** and the Vibe Coder **Pure Vibes**, since there may be no code involved.

## How it counts

- **Commits** are non-merge commits on any branch, authored in the given year, matched to you by email or name. A commit that appears in several clones or forks is counted once.
- **Times** use the timezone you committed in, so a 2 AM commit while traveling is still a 2 AM commit.
- **Lines** skip lock files, build output, vendored code, minified files and source maps.
- **Languages** are detected by file extension, with GitHub Linguist colors.
- **AI tokens** add up input, output and cache reads and writes, the way the tools bill them. A reply that a tool logs more than once is counted once, and so is a conversation kept in two places.
- **Time with AI** is counted in clock hours: an hour counts once if a tool answered you at any point in it, however many tools or sessions were running. Days and streaks come from those hours.
- **What you used AI for** counts each time Claude Code or Codex read, wrote or edited a file, by the kind of file, and is shown once there are at least 20 such calls. The other four tools don't log files in a way Commitale reads.

## Contributing

Ideas, bug reports and pull requests are very welcome. New personalities and translations are a great first contribution.

```bash
git clone https://github.com/qry6868/commitale && cd commitale
npm install
npm run demo     # builds fake repos with a year of history and runs on them
npm test
```

Translations live in [`src/i18n.ts`](src/i18n.ts). Add a language there and to `--lang`.

## License

[MIT](LICENSE)

<div align="center">

If commitale made you smile, **[give it a ⭐](https://github.com/qry6868/commitale)** so more people find it.

</div>
