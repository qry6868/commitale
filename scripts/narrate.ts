/**
 * Adds a spoken narration to the promo films: each line is spoken by a neural voice, placed
 * on the shot it describes, and mixed over the film's own music, which dips while the voice
 * speaks. The picture is copied untouched. Run it by hand after scripts/promo.ts:
 *
 *   node scripts/narrate.ts [--lang zh] [--voice zh-CN-YunxiNeural] [--tag yunxi] [--only tall]
 *
 * It narrates every promo/commitale-<lang>-*.mp4 it finds and writes each one beside it as
 * commitale-<lang>-<shape>[-120fps]-voice[-<tag>].mp4. --lines prints the timing and stops
 * before mixing; --only narrates just the films with that in their name.
 *
 * Needs ffmpeg on PATH and edge-tts (`pip install edge-tts`; set EDGE_TTS to its path if it
 * isn't on PATH). edge-tts sends the narration text to Microsoft's online speech service.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

interface Line {
  /** The earliest the line starts, and when it should be over, in seconds of film. */
  at: number;
  until: number;
  /** What is said, spelled so the voice says it right ("commit tale", not "commitale"). */
  say: string;
}

/**
 * The film's own order (the cuts are in scripts/promo/film.html): the hook over the terminal,
 * the title, five looks, no-code, the personalities, the posters, privacy, and where to find
 * it. Not every shot is spoken over: the music gets the first report and the personality reel.
 */
const LINES: Record<string, Line[]> = {
  zh: [
    { at: 0.1, until: 2.3, say: '今年，你用 AI 做了多少事？' },
    { at: 2.85, until: 5.4, say: '一条命令，生成你的年度报告。' },
    { at: 6.55, until: 9.1, say: '五种画风，由你的年度人格决定。' },
    { at: 9.3, until: 13.8, say: '熬夜的、早起的、周末才动手的，每个人的报告都不一样。' },
    { at: 14.1, until: 16.6, say: '不写代码也行，用 AI 做的事都算。' },
    { at: 16.8, until: 18.5, say: '九种人格，你是哪一种？' },
    { at: 20.2, until: 22.8, say: '一键生成海报，晒出你的一年。' },
    { at: 24.2, until: 26.6, say: '全程本地运行，数据不上传。' },
    { at: 26.9, until: 30.6, say: '开源免费。GitHub 搜索 commit tale。' },
  ],
};
const VOICES: Record<string, string> = { zh: 'zh-CN-YunxiNeural' };

const option = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const lang = option('lang', 'zh');
const lines = LINES[lang];
if (!lines) throw new Error(`No narration is written for --lang ${lang} yet (there is: ${Object.keys(LINES).join(', ')}).`);
const voice = option('voice', VOICES[lang]);
const tag = option('tag', '');
/**
 * How much faster than the voice's own pace everything is said, in percent. One pace for the
 * whole film: a line that runs long is rewritten or starts the next one late, never sped up,
 * since a voice that changes speed between sentences stops sounding like a person.
 */
const PACE = Number(option('pace', '10'));
/** The least silence between two lines, in seconds. */
const BREATH = 0.3;
/** The voice sits at this loudness; the music is turned down by MUSIC dB and dips further under speech. */
const VOICE_LUFS = -17;
const MUSIC = -4.5;

const promo = fileURLToPath(new URL('../promo/', import.meta.url));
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
const [tts, ...ttsArgs] = (process.env.EDGE_TTS ?? 'edge-tts').split('|');

const tmp = mkdtempSync(join(tmpdir(), 'commitale-voice-'));
try {
  // Speak each line and cut the silence the voice leaves around it. A line waits for the one before it.
  let free = 0;
  const spoken = lines.map((line, i) => {
    const mp3 = join(tmp, `line${i}.mp3`), wav = join(tmp, `line${i}.wav`);
    run(tts, [...ttsArgs, '--voice', voice, `--rate=${PACE >= 0 ? '+' : ''}${PACE}%`, '--text', line.say, '--write-media', mp3]);
    const trim = 'silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.01';
    run('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp3, '-af', `${trim},areverse,${trim},areverse`, '-ar', '48000', '-ac', '1', wav]);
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
    const out = join(promo, film.replace(/\.mp4$/, `-voice${tag ? `-${tag}` : ''}.mp4`));
    run('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(promo, film), '-i', mix, '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
      '-af', `volume=${(-16 - loudness(mix)).toFixed(2)}dB,alimiter=limit=0.84:level=disabled`, '-c:a', 'aac', '-b:a', '224k', '-movflags', '+faststart', out]);
    console.log(`Wrote ${out}`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
