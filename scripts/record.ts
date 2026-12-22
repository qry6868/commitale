/**
 * Records the README's animation (assets/demo.gif): a few seconds of the sample reports,
 * one look after another, as they really play. It drives a headless Chrome or Edge over
 * its debugging port, takes screenshots in real time, and has ffmpeg make the GIF.
 * Run it by hand after `npm run site`, when the report's look or motion changes:
 *
 *   npm run site && node scripts/record.ts
 *
 * Needs Chrome or Edge (set CHROME to its path if it isn't found) and ffmpeg on PATH.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [W, H] = [1280, 760];
const FPS = 12;
const OUT_WIDTH = 800;

/** A stretch of one sample report: where it starts, how long it runs, and what is clicked when. */
interface Scene {
  file: string;
  page: number;
  ms: number;
  /** Clicks, at a time into the scene: a point on the page, or the middle of an element. */
  clicks?: { at: number; x?: number; y?: number; on?: string }[];
}

const SCENES: Scene[] = [
  // Riso: the opening headline rises, then the commit count lands.
  { file: 'sample-nightOwl.html', page: 1, ms: 5600, clicks: [{ at: 2700, x: 900, y: 420 }] },
  // Pop comic: the guess, answered.
  { file: 'sample-weekendWarrior.html', page: 7, ms: 4400, clicks: [{ at: 2000, on: '.slide.active .choices button[data-pick="afternoon"]' }] },
  // Oil paint: the personality reel spins and lands.
  { file: 'sample-builder.html', page: 13, ms: 5200 },
  // Minimal: the year, day by day.
  { file: 'sample-earlyBird.html', page: 6, ms: 2400 },
  // Flat print: the fun facts.
  { file: 'sample-marathoner.html', page: 12, ms: 2400 },
];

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
if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status !== 0) throw new Error('ffmpeg was not found on PATH.');

const root = fileURLToPath(new URL('..', import.meta.url));
const site = join(root, 'site');
for (const scene of SCENES) if (!existsSync(join(site, scene.file))) throw new Error(`site/${scene.file} is missing. Run "npm run site" first.`);

const tmp = mkdtempSync(join(tmpdir(), 'commitale-record-'));
const port = 9300 + Math.floor(Math.random() * 400);
const chrome = spawn(browser, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmp, 'profile')}`, '--hide-scrollbars', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** The page's debugging socket, once the browser is up. */
async function connect(): Promise<WebSocket> {
  for (let tries = 0; tries < 100; tries++) {
    try {
      const pages = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
      const page = pages.find((p) => p.type === 'page');
      if (page) {
        const socket = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((open, fail) => {
          socket.onopen = open;
          socket.onerror = fail;
        });
        return socket;
      }
    } catch {
      // Not listening yet.
    }
    await sleep(100);
  }
  throw new Error('The browser did not start.');
}

const socket = await connect();
let lastId = 0;
const waiting = new Map<number, (result: any) => void>();
socket.onmessage = (event) => {
  const message = JSON.parse(String(event.data));
  waiting.get(message.id)?.(message.result ?? {});
  waiting.delete(message.id);
};
const send = (method: string, params: object = {}): Promise<any> =>
  new Promise((done) => {
    waiting.set(++lastId, done);
    socket.send(JSON.stringify({ id: lastId, method, params }));
  });
const evaluate = async (expression: string): Promise<any> => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.value;

let frames = 0;
try {
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  for (const scene of SCENES) {
    await send('Page.navigate', { url: 'about:blank' });
    await send('Page.navigate', { url: `${pathToFileURL(join(site, scene.file)).href}#${scene.page}` });
    // The demo's own badge and the film grain stay out of the picture: the grain alone would
    // bloat the file. They go as soon as the page has a body, before the first screenshot.
    const hide = `document.head.insertAdjacentHTML('beforeend', '<style>.grain,.demo-badge{display:none!important}</style>')`;
    while (!(await evaluate(`document.readyState === 'complete' && !!document.querySelector('.slide.active') && (${hide}, true)`))) await sleep(10);
    const clicks = [...(scene.clicks ?? [])];
    const shots: { at: number; png: Buffer }[] = [];
    const started = performance.now();
    for (let at = 0; at < scene.ms; at = performance.now() - started) {
      while (clicks[0] && clicks[0].at <= at) {
        const click = clicks.shift()!;
        const point = click.on
          ? await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(click.on)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`)
          : { x: click.x, y: click.y };
        for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', clickCount: 1 });
      }
      const shot = await send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
      shots.push({ at: performance.now() - started, png: Buffer.from(shot.data, 'base64') });
    }
    // Screenshots come when they come; lay them on an even beat, each held until the next.
    for (let beat = 0; beat * (1000 / FPS) < scene.ms; beat++) {
      const due = beat * (1000 / FPS);
      const shot = shots.findLast((s) => s.at <= due) ?? shots[0];
      writeFileSync(join(tmp, `frame-${String(frames++).padStart(5, '0')}.png`), shot.png);
    }
    console.log(`${scene.file}: ${shots.length} screenshots in ${(scene.ms / 1000).toFixed(1)}s`);
  }
} finally {
  await Promise.race([send('Browser.close'), sleep(2000)]);
  socket.close();
  chrome.kill();
}

const out = join(root, 'assets', 'demo.gif');
const filters = `fps=${FPS},scale=${OUT_WIDTH}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`;
const made = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(tmp, 'frame-%05d.png'), '-vf', filters, '-loop', '0', out], { stdio: 'inherit' });
// Chrome can hold its profile for a moment after it closes.
await sleep(500);
rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
if (made.status !== 0) throw new Error('ffmpeg could not make the GIF.');
console.log(`Wrote ${out}: ${frames} frames at ${FPS} a second`);
