/**
 * Adds a spoken narration to the promo films: the lines in scripts/promo/narration.json,
 * spoken beforehand by scripts/promo/voice.py (a speech model on this machine's graphics
 * card), are placed on the shots they describe and mixed over the film's own music, which
 * dips while the voice speaks. The picture is copied untouched. Run it by hand:
 *
 *   python scripts/promo/voice.py --speaker Vivian
 *   node scripts/narrate.ts --voice vivian [--lang zh] [--only tall] [--main]
 *
 * It narrates every promo/commitale-<lang>-*.mp4 it finds and writes each one beside it as
 * commitale-<lang>-<shape>[-120fps]-voice-<voice>.mp4, or -voice.mp4 with --main (the voice
 * the film ships with). --lines prints the timing and stops before mixing; --only narrates
 * just the films with that in their name. Needs ffmpeg on PATH.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

interface Line {
  /** The earliest the line starts, and when it should be over, in seconds of film. */
  at: number;
  until: number;
  say: string;
}

const option = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const lang = option('lang', 'zh');
const script = JSON.parse(readFileSync(new URL('./promo/narration.json', import.meta.url), 'utf8'))[lang] as { lines: Line[] } | undefined;
if (!script) throw new Error(`No narration is written for --lang ${lang} yet.`);
const lines = script.lines;
const voice = option('voice', '');
/** The least silence between two lines, in seconds. */
const BREATH = 0.3;
/** The voice sits at this loudness; the music is turned down by MUSIC dB and dips further under speech. */
const VOICE_LUFS = -17;
const MUSIC = -4.5;

const promo = fileURLToPath(new URL('../promo/', import.meta.url));
const takes = join(promo, 'voice', voice);
if (!voice || !lines.every((_, i) => existsSync(join(takes, `line${i}.wav`)))) throw new Error(`No spoken lines in promo/voice/${voice || '<voice>'}. Run scripts/promo/voice.py first, then pass --voice.`);
const only = option('only', '');
const films = existsSync(promo) ? readdirSync(promo).filter((f) => new RegExp(`^commitale-${lang}-(wide|tall)(-\\d+fps)?\\.mp4$`).test(f) && f.includes(only)) : [];
if (!films.length) throw new Error(`No promo/commitale-${lang}-*.mp4 to narrate. Run scripts/promo.ts first.`);

const run = (command: string, args: string[]): string => {
  const done = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (done.error || done.status !== 0) throw new Error(`${command} failed: ${done.error?.message ?? done.stderr.slice(-600)}`);
  return done.stdout + done.stderr;
};
const seconds = (file: string): number => Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]));
const loudness = (file: string): number => Number(run('ffmpeg', ['-hide_banner', '-i', file, '-af', 'ebur128', '-f', 'null', '-']).match(/I:\s+(-?[\d.]+) LUFS(?![\s\S]*I:\s)/)![1]);
const tmp = mkdtempSync(join(tmpdir(), 'commitale-voice-'));
try {
  // Each line where it belongs. A line waits for the one before it; none is sped up to fit.
  let free = 0;
  const spoken = lines.map((line, i) => {
    const wav = join(tmp, `line${i}.wav`);
    run('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(takes, `line${i}.wav`), '-ar', '48000', '-ac', '1', wav]);
    const length = seconds(wav), at = Math.max(line.at, free);
    free = at + length + BREATH;
    const late = at + length - line.until;
    console.log(`${at.toFixed(2).padStart(5)}–${(at + length).toFixed(2).padEnd(5)} ${(late > 0.05 ? `+${late.toFixed(2)}s late` : 'fits').padEnd(11)} ${line.say}`);
    return { ...line, at, wav, length };
  });
  if (process.argv.includes('--lines')) process.exit(0);

  // The whole narration as one track, each line where it belongs, at an even loudness.
  const total = seconds(join(promo, films[0]));
  const raw = join(tmp, 'voice-raw.wav');
  run('ffmpeg', ['-y', '-loglevel', 'error', ...spoken.flatMap((s) => ['-i', s.wav]), '-filter_complex',
    `${spoken.map((s, i) => `[${i}:a]adelay=${Math.round(s.at * 1000)}:all=1[v${i}]`).join(';')};${spoken.map((_, i) => `[v${i}]`).join('')}amix=inputs=${spoken.length}:normalize=0,highpass=f=75,acompressor=threshold=-21dB:ratio=2.5:attack=6:release=140,apad=whole_dur=${total}[out]`,
    '-map', '[out]', '-t', String(total), raw]);
  const track = join(tmp, 'voice.wav');
  run('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', `volume=${(VOICE_LUFS - loudness(raw)).toFixed(2)}dB,alimiter=limit=0.84:level=disabled`, '-ac', '2', track]);

  for (const film of films) {
    // The music gives way while the voice speaks and comes back between the lines.
    const mix = join(tmp, 'mix.wav');
    run('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(promo, film), '-i', track, '-filter_complex',
      `[1:a]asplit=2[say][key];[0:a]volume=${MUSIC}dB[music];[music][key]sidechaincompress=threshold=0.006:ratio=9:attack=20:release=450[under];[under][say]amix=inputs=2:normalize=0[out]`,
      '-map', '[out]', '-t', String(total), mix]);
    const out = join(promo, film.replace(/\.mp4$/, process.argv.includes('--main') ? '-voice.mp4' : `-voice-${voice}.mp4`));
    run('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(promo, film), '-i', mix, '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
      '-af', `volume=${(-16 - loudness(mix)).toFixed(2)}dB,alimiter=limit=0.84:level=disabled`, '-c:a', 'aac', '-b:a', '224k', '-movflags', '+faststart', out]);
    console.log(`Wrote ${out}`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
