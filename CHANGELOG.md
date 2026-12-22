# Changelog

## 0.5.1

Three personalities were too hard to earn. The rules were tried on a year of real history from 454 active authors of 17 open-source projects, and these three came out far rarer than the rest:

- **The Early Bird** needs 20% of your commits between 5 and 9 AM, down from 25%. About 10% of those authors earn it now, up from 6%.
- **The Marathoner** needs 14 days in a row, down from 21. About 7% earn it, up from 3%. The same goes for days in a row with AI in a report told from AI usage alone.
- **The Polyglot** needs 4 programming languages at 5% of your changes each, down from 5. Markdown, YAML and TOML no longer count toward it, so a project with a README and a workflow file isn't two languages richer. About 2% earn it in a single project, up from 0.4%; across all your repositories it will be more.

If your year sits between the old lines and the new ones, your personality or badges may change.

## 0.5.0

**For everyone who works with AI, not only people who write code.** See a [sample report told from AI usage alone](https://qry6868.github.io/commitale/ai.html).

- **No commits? No git? You still get a report.** When Commitale finds no commits of yours, it tells the year from your AI tools instead: the tokens you went through month by month, about how many copies of *War and Peace* that comes to, when you work with AI, your longest run of days and your latest night. Before, it stopped with "no git repositories found". `--ai-only` asks for this report even when you have commits.
- **A personality from your time with AI.** In that report the Night Owl, Early Bird, Weekend Warrior, Marathoner and Professional are earned from the hours you spent with AI, with the same looks, music, posters and share cards. The words change with it: "My 2026 with AI", days with AI, and AI styles called the Co-Pilot and Pure Vibes.
- **New page, "What you used AI for"**, in every report: code, writing, data, video and audio, or images, from the kinds of files Claude Code and Codex handled for you. Only each file's extension is read; its name and path are thrown away at once. Shown once there are at least 20 such calls.
- **Time with AI is now measured**, in clock hours, for all six tools, which is what the AI-only report's heatmap, rhythm and personality are built on.
- The words no longer assume you code: "Your year with AI" instead of "Your AI pair-programming year", and "AI tokens" instead of "AI coding tokens".
- git is no longer required to run Commitale; it is needed only for the parts about your commits.
- The privacy note says what is read now: usage counts, timestamps, model names and file types, and never prompts, replies, code or file names.

## 0.4.0

**[See it live](https://qry6868.github.io/commitale/)**, or browse [every personality and its look](https://qry6868.github.io/commitale/personalities.html).

- **One command covers everything, wherever you run it.** `npx commitale` used to wrap only the project you were standing in; now it always searches your home folder and drives and wraps every repository it finds. For just one project, name it: `npx commitale .`
- **Share images lead back to the project.** Every poster carries a QR code, the command and the address; the code is drawn over the paper texture and was checked to scan at half size and after JPEG compression. The stats card and the caption name the address too.
- **Sharing in one tap.** "Copy image" puts the picture on your clipboard to paste into a post or chat, "Share…" opens your phone's share sheet with the picture and caption, and "Post on X" opens a post with the caption and copies the picture for you to paste.
- **A stronger opening.** The first page sets your name in huge type that rises word by word, then hooks you with your year's own numbers before any page explains them.
- **Numbers that land.** Your commit count fills the page, and the big numbers swell in instead of fading.
- **A guess along the way.** Before the report says when you commit the most, it asks you to pick. Move on without picking and it shows the answer first.
- **Each look has its own music.** The same four chords, played quick and bright for the comic look, slow and warm for oil paint, sparse for minimal and swung for riso. Pages turn with a breath of noise, numbers tick as they count, and the music drops away while the personality reel spins.
- A counting number can no longer flash a negative value in its first frame.
- **Four more AI coding tools count toward your AI year**: DeepSeek Harness, Antigravity (app, IDE and CLI), Gemini CLI and WorkBuddy, beside Claude Code and Codex. As before, only usage counts, timestamps and model names are read. Compressed DeepSeek Harness logs need Node.js 22.15 or newer and Antigravity's databases need 22.5; on an older Node.js they are left out and Commitale says so. Antigravity's databases are read from a temporary copy, so nothing is written beside them.

- New page, **Things you might not have noticed**: the quirks of your year, such as commits after 6 PM on a Friday, fixes in a row, reverts, your longest session and commits on holidays. Only the ones that stand out are shown.
- **Every personality and AI style has its own badge** instead of an emoji, in a flat, print-poster style: a character built from simple shapes, peeking over **your own number** (your latest commit, your streak, your fixes…), so no two people's badges are the same. On the report they move (the owl blinks and follows your pointer, the clock runs, the robot in headphones nods along); on the posters and stats cards they stand still, and they look the same on every system.
- **A new look for the report, in the same flat print style as the badges.** The glows and gradients are gone: the big moments are full-page colour fields with a giant shape cut off by the edges, and the chart pages stay near-black with small shapes in the corners, all from one palette picked per personality, with a light paper grain on top. Shapes slide in as each page opens and then drift. The moments and fun facts have small drawn icons instead of emoji, and lines added and removed, commit types and languages take their colours from the same palette.
- **The posters take your personality's look too**, so a Weekend Warrior posts a comic, a Steady Builder an oil painting and a Night Owl a risograph print. The posters are flat now, with no gradients, and downloads carry the headline font as well as the body font, so a saved PNG or SVG looks the same as the page.
- A personality based on a share of your commits (Night Owl, Early Bird, Weekend Warrior, Bug Hunter, Polyglot, Professional) now needs at least 20 commits in the year, so one commit on a Saturday no longer makes a Weekend Warrior.
- Fixes for small years and long text: "1 commit" and "on 1 day" instead of "1 commits" and "on 1 different days", no more "0% of the days", long commit messages and repo names stay inside their cards, and the "no repositories found" message names the full folder path.
- The stats card is flat too, in your personality's colours, with no glows, and its year-on-year numbers no longer run into their labels.
- Links to the live demo show the poster in previews on X, Discord, Slack and the like.
- With reduced motion on, pages turn with a short fade instead of a hard cut.
- **Some personalities get a look of their own.** The Weekend Warrior and the Bug Hunter read like a comic book: ink outlines, hard shadows, halftone dots and pages that slash in like panels. The Steady Builder is oil paint on canvas: earthy oil colours on a dark umber ground, brushed shapes, charts and cards, italic book-face headlines, and pages that bleed open like wet paint. The Early Bird and the 9-to-5er are minimal: paper, a single ink, light type, hairlines and a dotted heatmap, with pages that cross-fade. The Night Owl and the Polyglot are risograph prints: fluorescent inks on coloured paper stock, slightly off register, text in blue ink, and pages that feed in like paper through the drum. The Marathoner and the Cleaner keep the flat print look.
- **Pages turn like a story now**: the next page opens as a circle from where you tapped (or from the side you swiped), while the last one sinks back.
- **The personality reveal is a moment now**: every personality's badge spins past like a slot machine, slows down and lands on yours, with a burst of light, the name rising letter by letter and, with the soundtrack on, a chime.
- The live demo has a page of [every personality and AI style](https://qry6868.github.io/commitale/personalities.html), with what earns each one, the look each personality's report is drawn in, and a sample report for every personality, from a year of demo history that really earns it, so all five looks can be seen.
- Every page fits on one screen on small phones (360×640 and up).
- The wide poster shows your name.
- The report and share text say "coding recap" / "Coding 年度报告", matching the posters.

## 0.3.0

**[See it live](https://qry6868.github.io/commitale/)**: a full report on sample data, nothing to install.

### Share cards

- **New poster style**, after the year-in-review posters people actually post: a big "My 2026 coding recap" title, your personality on a full-width color block, the fact that earned it ("38% of my commits landed between 10 PM and 5 AM"), your AI style, your year drawn as a waveform with month labels, what you shipped, your top languages, and a row of headline numbers.
- Posters and stats cards both come in wide, square and story sizes. Pick a style and size on the last page of the report.
- **Share cards never show repo names or commit messages.** The report you keep still does.
- Your AI style now sits beside your personality on every card.
- Two display fonts (Space Grotesk and Anton, both SIL Open Font License) are built in, so cards look the same everywhere, PNG downloads included.

### Report

- A mellow soundtrack, synthesised live in your browser. It starts on your first tap; the button in the corner turns it off.
- The AI pages come earlier, right after your commits. Your AI style now comes from the total tokens you spent this year.
- New pages and charts: what you committed (features, fixes, refactors…), commits by month and weekday, added versus deleted lines, and a two-column summary page.
- Every animation now runs reliably, and slides fit on small phones.

### Reliability

- Clear message when git isn't installed.
- Auto-search gives up on a slow drive after 20 seconds and says so, instead of hanging.
- A repo that takes more than two minutes to read is skipped and named.
- Very large AI usage logs (over 512 MB) are read in full, instead of silently skipped.

## 0.2.0

- AI usage page from your local Claude Code and Codex logs (token counts only; prompts and code are never read), with five AI styles.
- Year-over-year comparison, personality color themes, square and story cards, and a tap-through story report.
- With no folder given, Commitale finds your repositories on its own.

## 0.1.x

- First release as Commitale (renamed from git-wrapped), with a step-by-step quick start and troubleshooting guide.
