/**
 * Puts a spoken narration on the promo films: the track that scripts/promo/voice.py spoke and
 * timed to the film (promo/voice/<voice>/narration.wav) is mixed over the film's own music,
 * which dips while the voice speaks, and its subtitles are drawn on the picture, a phrase at
 * a time. Run it by hand:
 *
 *   python scripts/promo/voice.py --tag narrator
 *   node scripts/narrate.ts --voice narrator [--lang zh] [--only tall] [--main] [--no-subtitles]
 *
 * It narrates every promo/commitale-<lang>-<shape>-plain*.mp4 it finds (the cut without the
 * film's own captions: `node scripts/promo.ts --plain`), or with --no-subtitles the usual cut,
 * and writes each one beside it as commitale-<lang>-<shape>[-120fps]-voice-<voice>.mp4, or
 * -voice.mp4 with --main (the voice the film ships with). --only narrates just the films with
 * that in their name. Without subtitles the picture is copied untouched. Needs ffmpeg.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const option = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const lang = option('lang', 'zh');
const voice = option('voice', '');
const subtitled = !process.argv.includes('--no-subtitles');
/** The voice sits at this loudness; the music is turned down by MUSIC dB and dips further under speech. */
const VOICE_LUFS = -17;
const MUSIC = -4.5;

const promo = fileURLToPath(new URL('../promo/', import.meta.url));
const spoken = join(promo, 'voice', voice);
if (!voice || !existsSync(join(spoken, 'narration.wav'))) throw new Error(`No narration in promo/voice/${voice || '<voice>'}. Run scripts/promo/voice.py first, then pass --voice.`);
const only = option('only', '');
const films = readdirSync(promo).filter((f) => new RegExp(`^commitale-${lang}-(wide|tall)${subtitled ? '-plain' : ''}(-\\d+fps)?\\.mp4$`).test(f) && f.includes(only));
if (!films.length) throw new Error(`No promo/commitale-${lang}-*${subtitled ? '-plain' : ''}.mp4 to narrate. Run scripts/promo.ts${subtitled ? ' --plain' : ''} first.`);

const run = (command: string, args: string[], cwd?: string): string => {
  const done = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, cwd });
  if (done.error || done.status !== 0) throw new Error(`${command} failed: ${done.error?.message ?? done.stderr.slice(-600)}`);
  return done.stdout + done.stderr;
};
const seconds = (file: string): number => Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]));
const loudness = (file: string): number => Number(run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128', '-f', 'null', '-']).match(/I:\s+(-?[\d.]+) LUFS(?![\s\S]*I:\s)/)![1]);

/**
 * Subtitles in the film's own manner: one short phrase at a time on a dark chip with a yellow
 * edge, low enough to clear the reports and high enough to clear a phone app's own controls.
 */
const SHAPES = { tall: { w: 1080, h: 1920, size: 68, up: 318, pad: 16 }, wide: { w: 1920, h: 1080, size: 50, up: 34, pad: 13 } };
const stamp = (t: number): string => `${Math.floor(t / 3600)}:${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const subtitles = (shape: keyof typeof SHAPES): string => {
  const { w, h, size, up, pad } = SHAPES[shape];
  const events = JSON.parse(readFileSync(join(spoken, 'takes.json'), 'utf8')).subtitles as { from: number; to: number; text: string }[];
  return [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${w}`, `PlayResY: ${h}`, 'WrapStyle: 2', 'ScaledBorderAndShadow: yes', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    // BorderStyle 3 is a box: its colour is the outline's (ink), its offset shadow the back colour's (the film's yellow, as BGR).
    `Style: Say,Microsoft YaHei,${size},&H00FFFFFF,&H00FFFFFF,&H001D1616,&H004EC1F2,-1,0,0,0,100,100,1,0,3,${pad},7,2,40,40,${up},1`, '',
    '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    // One at a time: two on screen together would be stacked, and the line would jump.
    ...events.map((e, i) => `Dialogue: 0,${stamp(e.from)},${stamp(Math.min(e.to, (events[i + 1]?.from ?? Infinity) - 0.02))},Say,,0,0,0,,${e.text}`),
  ].join('\n') + '\n';
};

const tmp = mkdtempSync(join(tmpdir(), 'commitale-voice-'));
try {
  // The narration at an even loudness, as long as the film.
  const total = seconds(join(promo, films[0]));
  const raw = join(tmp, 'voice-raw.wav');
  run('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(spoken, 'narration.wav'), '-af', `highpass=f=75,acompressor=threshold=-21dB:ratio=2.5:attack=6:release=140,apad=whole_dur=${total}`, '-t', String(total), raw]);
  const track = join(tmp, 'voice.wav');
  run('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', `volume=${(VOICE_LUFS - loudness(raw)).toFixed(2)}dB,alimiter=limit=0.84:level=disabled`, '-ac', '2', track]);

  for (const film of films) {
    // The music gives way while the voice speaks and comes back between the lines.
    const mix = join(tmp, 'mix.wav');
    run('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(promo, film), '-i', track, '-filter_complex',
      `[1:a]asplit=2[say][key];[0:a]volume=${MUSIC}dB[music];[music][key]sidechaincompress=threshold=0.006:ratio=9:attack=20:release=450[under];[under][say]amix=inputs=2:normalize=0[out]`,
      '-map', '[out]', '-t', String(total), mix]);
    const out = join(promo, film.replace('-plain', '').replace(/\.mp4$/, process.argv.includes('--main') ? '-voice.mp4' : `-voice-${voice}.mp4`));
    const shape = film.includes('-tall') ? 'tall' : 'wide';
    if (subtitled) writeFileSync(join(tmp, 'say.ass'), '\ufeff' + subtitles(shape));
    // ffmpeg reads the subtitle file's name inside a filter, where a drive letter's colon breaks it: run it from that folder instead.
    const picture = subtitled ? ['-vf', 'ass=say.ass', '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-pix_fmt', 'yuv420p'] : ['-c:v', 'copy'];
    run('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(promo, film), '-i', mix, '-map', '0:v', '-map', '1:a', ...picture,
      '-af', `volume=${(-16 - loudness(mix)).toFixed(2)}dB,alimiter=limit=0.84:level=disabled`, '-c:a', 'aac', '-b:a', '224k', '-movflags', '+faststart', out], tmp);
    console.log(`Wrote ${out}`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
