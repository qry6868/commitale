/**
 * Draws the project's own pictures from the demo data: the poster and stats card the
 * README shows (assets/demo-poster.svg, assets/demo-card.svg, and for a year with AI alone
 * assets/demo-poster-ai.svg and assets/demo-poster-ai-zh.svg) and the images link
 * previews show (assets/og-en.png, assets/og-zh.png). Previews need a real image, not an
 * SVG, so those are screenshots taken with Chrome or Edge; scripts/site.ts just copies
 * them. Run it by hand when the posters or the demo data change:
 *
 *   node scripts/og.ts
 *
 * Set CHROME to the browser's path if it isn't found.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { strings, stringsFor } from '../src/i18n.ts';
import { CARD_SIZES, renderCard } from '../src/render/card.ts';
import { renderPoster } from '../src/render/poster.ts';
import type { Wrapped } from '../src/stats.ts';

const BROWSERS = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
const browser = BROWSERS.find((path) => path && existsSync(path));
if (!browser) throw new Error('No Chrome or Edge found. Set CHROME to its path.');

const root = fileURLToPath(new URL('..', import.meta.url));
const json = spawnSync(process.execPath, [join(root, 'scripts', 'demo.ts'), '--json'], { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024 });
if (json.status !== 0) process.exit(json.status ?? 1);
const demo = JSON.parse(json.stdout.toString()) as Wrapped;

// Standalone files, so they carry their fonts.
writeFileSync(join(root, 'assets', 'demo-poster.svg'), renderPoster(demo, strings('en'), 'wide', { embedFont: true }));
writeFileSync(join(root, 'assets', 'demo-card.svg'), renderCard(demo, strings('en'), 'wide', { embedFont: true }));
console.log('Wrote assets/demo-poster.svg and assets/demo-card.svg');

// The year of someone who doesn't code, told from AI usage alone.
const aiJson = spawnSync(process.execPath, [join(root, 'scripts', 'demo.ts'), '--ai-only', '--json'], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
if (aiJson.status !== 0) process.exit(aiJson.status ?? 1);
const aiDemo = JSON.parse(aiJson.stdout.toString()) as Wrapped;
writeFileSync(join(root, 'assets', 'demo-poster-ai.svg'), renderPoster(aiDemo, stringsFor('en', aiDemo), 'wide', { embedFont: true }));
writeFileSync(join(root, 'assets', 'demo-poster-ai-zh.svg'), renderPoster(aiDemo, stringsFor('zh', aiDemo), 'wide', { embedFont: true }));
console.log('Wrote assets/demo-poster-ai.svg and assets/demo-poster-ai-zh.svg');

const tmp = mkdtempSync(join(tmpdir(), 'commitale-og-'));
const [W, H] = CARD_SIZES.wide;
for (const lang of ['en', 'zh'] as const) {
  // Square corners: a preview is cropped by whatever shows it.
  const svg = renderPoster(demo, strings(lang), 'wide', { embedFont: true }).replace('rx="28"', 'rx="0"');
  const file = join(tmp, `${lang}.svg`);
  writeFileSync(file, svg);
  const out = join(root, 'assets', `og-${lang}.png`);
  const shot = spawnSync(browser, ['--headless=new', '--hide-scrollbars', `--user-data-dir=${join(tmp, 'profile')}`, `--window-size=${W},${H}`, '--virtual-time-budget=2000', `--screenshot=${out}`, pathToFileURL(file).href], { stdio: 'ignore' });
  if (shot.status !== 0 || !existsSync(out)) throw new Error(`The browser couldn't draw ${out}`);
  console.log(`Wrote ${out}`);
}
rmSync(tmp, { recursive: true, force: true });
