/**
 * Renders the promo film (promo/commitale-<lang>-<shape>.mp4): the page in scripts/promo/
 * plays real sample reports and posters to a soundtrack it synthesises itself. A headless
 * Chrome or Edge draws it one frame at a time on a clock this script owns
 * (scripts/promo/clock.js), so the film is smooth however slow a frame is to draw, and
 * ffmpeg joins the frames and the sound. Run it by hand after `npm run site`:
 *
 *   npm run site && node scripts/promo.ts [--lang zh|en] [--shape wide|tall] [--fps 60]
 *
 * The film is 60 frames a second, the most the big platforms keep. Another --fps goes in the
 * file's name (commitale-zh-wide-120fps.mp4), since not every platform takes more than 60.
 * --plain leaves out the film's own captions (commitale-zh-wide-plain.mp4), for the cut that
 * scripts/narrate.ts gives a narration and subtitles.
 * --sound writes only the soundtrack (promo/score.wav).
 * --still 5,12.5 writes those moments as pictures (promo/stills/) instead of a film;
 * --still 8:9.5:0.1 writes a run of them.
 * Needs Chrome or Edge (set CHROME to its path if it isn't found) and ffmpeg on PATH.
 */
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strings } from '../src/i18n.ts';
import { type CardFormat } from '../src/render/card.ts';
import { renderPoster } from '../src/render/poster.ts';
import { qrCode } from '../src/render/qr.ts';
import type { PersonaId, Wrapped } from '../src/stats.ts';

const option = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const lang = option('lang', 'zh') === 'en' ? 'en' : 'zh';
const shape = option('shape', 'wide') === 'tall' ? 'tall' : 'wide';
const fps = Number(option('fps', '60'));
// Moments to draw as pictures: "5,12.5", or a run of them as "8:9.5:0.1".
const soundOnly = process.argv.includes('--sound');
const plain = process.argv.includes('--plain');
const stills = option('still', '')
  .split(',')
  .filter(Boolean)
  .flatMap((part) => {
    const [from, to, by] = part.split(':').map(Number);
    return to ? Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => +(from + i * by).toFixed(3)) : [from];
  });
const [W, H] = shape === 'tall' ? [1080, 1920] : [1920, 1080];

/** One personality for each look, in the order the film shows the looks. */
const CAST: PersonaId[] = ['nightOwl', 'weekendWarrior', 'builder', 'earlyBird', 'marathoner'];
const FORMATS: CardFormat[] = ['wide', 'square', 'story'];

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
const prefix = lang === 'zh' ? 'zh-' : '';
for (const file of [...CAST.map((id) => `${prefix}sample-${id}.html`), `${prefix}ai.html`]) if (!existsSync(join(root, 'site', file))) throw new Error(`site/${file} is missing. Run "npm run site" first.`);

// The posters the film shows are the real ones, drawn from the same sample years.
const out = join(root, 'promo');
const cache = join(out, 'cache');
mkdirSync(cache, { recursive: true });
let year = new Date().getFullYear();
for (const id of CAST) {
  const file = join(cache, `demo-${id}.json`);
  if (!existsSync(file)) {
    console.log(`Making the ${id} sample year…`);
    const json = spawnSync(process.execPath, [join(root, 'scripts', 'demo.ts'), '--persona', id, '--json'], { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024 });
    if (json.status !== 0) process.exit(json.status ?? 1);
    writeFileSync(file, json.stdout);
  }
  const demo = JSON.parse(readFileSync(file, 'utf8')) as Wrapped;
  year = demo.year;
  for (const format of id === CAST[0] ? FORMATS : [shape === 'tall' ? 'story' : 'wide'] as CardFormat[]) {
    writeFileSync(join(cache, `poster-${id}-${format}-${lang}.svg`), renderPoster(demo, strings(lang), format, { embedFont: true }));
  }
}
writeFileSync(join(cache, 'qr.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${qrCode(0, 0, 200, 16)}</svg>`);

// The film and the reports it embeds must share an origin, so they are served, not opened.
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = createServer((request, response) => {
  const path = normalize(join(root, decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname)));
  if (!path.startsWith(root.endsWith(sep) ? root : root + sep) || !existsSync(path)) return void response.writeHead(404).end();
  response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(readFileSync(path));
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
const origin = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;

const tmp = mkdtempSync(join(tmpdir(), 'commitale-promo-'));
const port = 9300 + Math.floor(Math.random() * 400);
const chrome = spawn(browser, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmp, 'profile')}`, '--hide-scrollbars', '--force-device-scale-factor=1', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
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
const waiting = new Map<number, { done: (result: any) => void; fail: (error: Error) => void }>();
socket.onmessage = (event) => {
  const message = JSON.parse(String(event.data));
  if (message.method === 'Runtime.exceptionThrown') console.error('Page error:', message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') console.error('Page console:', message.params.args.map((a: any) => a.value ?? a.description).join(' '));
  const call = waiting.get(message.id);
  if (!call) return;
  waiting.delete(message.id);
  if (message.error) call.fail(new Error(message.error.message));
  else call.done(message.result ?? {});
};
const send = (method: string, params: object = {}): Promise<any> =>
  new Promise((done, fail) => {
    waiting.set(++lastId, { done, fail });
    socket.send(JSON.stringify({ id: lastId, method, params }));
  });
async function evaluate(expression: string): Promise<any> {
  const reply = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
  return reply.result?.value;
}
const run = (command: string, args: string[]): string => {
  const done = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (done.status !== 0) throw new Error(`${command} failed:\n${done.stderr}`);
  return done.stderr;
};

const name = `commitale-${lang}-${shape}${plain ? '-plain' : ''}${fps === 60 ? '' : `-${fps}fps`}`;
/** Thrown to leave early, once what was asked for is written. */
class Stop extends Error {}
try {
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync(join(root, 'scripts', 'promo', 'clock.js'), 'utf8') });
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${origin}/scripts/promo/film.html?lang=${lang}&shape=${shape}&year=${year}${plain ? '&captions=off' : ''}` });
  while (!(await evaluate(`document.readyState === 'complete' && !!window.__film`))) await sleep(50);
  const seconds: number = await evaluate('__film.ready.then(() => __film.seconds)');
  const total = Math.round(seconds * fps);
  const shot = async (): Promise<Buffer> => Buffer.from((await send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })).data, 'base64');

  if (stills.length) {
    mkdirSync(join(out, 'stills'), { recursive: true });
    const wanted = new Map(stills.map((s) => [Math.round(s * fps), s]));
    for (let frame = 0; frame <= Math.max(...wanted.keys()); frame++) {
      await evaluate(`__film.step(${frame / fps})`);
      if (wanted.has(frame)) {
        const file = join(out, 'stills', `${name}-${wanted.get(frame)!.toFixed(2).padStart(5, '0')}.png`);
        writeFileSync(file, await shot());
        console.log(`Wrote ${file}`);
      }
    }
  } else {
    // The soundtrack: rendered by the page, then brought to the loudness platforms expect.
    const wav = join(tmp, 'score.wav');
    writeFileSync(wav, Buffer.from(await evaluate('__film.audio()'), 'base64'));
    if (soundOnly) {
      copyFileSync(wav, join(out, 'score.wav'));
      console.log(`Wrote ${join(out, 'score.wav')}`);
      process.exitCode = 0;
      throw new Stop();
    }
    const measured = JSON.parse(run('ffmpeg', ['-hide_banner', '-i', wav, '-af', 'loudnorm=I=-15:TP=-2.5:LRA=11:print_format=json', '-f', 'null', '-']).match(/\{[^{}]*"input_i"[^{}]*\}/)![0]);
    const level = `loudnorm=I=-15:TP=-2.5:LRA=11:measured_I=${measured.input_i}:measured_TP=${measured.input_tp}:measured_LRA=${measured.input_lra}:measured_thresh=${measured.input_thresh}:offset=${measured.target_offset}:linear=true`;
    const file = join(out, `${name}.mp4`);
    const ffmpeg = spawn(
      'ffmpeg',
      ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-', '-i', wav]
        .concat(['-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-profile:v', 'high'])
        .concat(['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-af', level, '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', file]),
      { stdio: ['pipe', 'inherit', 'inherit'] },
    );
    const began = Date.now();
    for (let frame = 0; frame < total; frame++) {
      await evaluate(`__film.step(${frame / fps})`);
      if (!ffmpeg.stdin.write(await shot())) await once(ffmpeg.stdin, 'drain');
      if (frame % (fps * 4) === 0) console.log(`${(frame / fps).toFixed(0).padStart(3)}s of ${seconds}s drawn (${((Date.now() - began) / 1000).toFixed(0)}s)`);
    }
    ffmpeg.stdin.end();
    const [code] = await once(ffmpeg, 'close');
    if (code !== 0) throw new Error('ffmpeg could not make the film.');
    console.log(`Wrote ${file}: ${total} frames at ${fps} a second`);
  }
} catch (error) {
  if (!(error instanceof Stop)) throw error;
} finally {
  await Promise.race([send('Browser.close').catch(() => {}), sleep(2000)]);
  socket.close();
  chrome.kill();
  server.close();
  // Chrome can hold its profile for a moment after it closes.
  await sleep(500);
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
