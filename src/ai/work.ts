import { languageOf } from '../languages.ts';

/**
 * What the AI was put to work on, told from the kinds of files it handled. A tool's log
 * records the files it read, wrote and ran commands on; of each, only the extension is
 * ever looked at (".py", ".docx", ".mp4"): never its name, its folder or what is in it.
 */
export type WorkKind = 'code' | 'writing' | 'data' | 'media' | 'design';

const list = (kind: WorkKind, exts: string): [string, WorkKind][] => exts.split(' ').map((ext) => [ext, kind]);

/** Checked before the language table, which would call Markdown and SVG code. */
const BY_EXT = new Map<string, WorkKind>([
  ...list('writing', 'md markdown mdx txt rst tex docx doc odt rtf pdf pptx ppt key pages epub'),
  ...list('data', 'csv tsv xlsx xls xlsm ods parquet sqlite db numbers jsonl ndjson'),
  ...list('media', 'mp4 mov mkv avi webm m4v mp3 wav flac m4a aac ogg srt ass vtt prproj aep drp fcpxml'),
  ...list('design', 'png jpg jpeg gif webp avif svg psd ai fig sketch xd blend obj stl glb ico heic tiff'),
  ...list('code', 'json toml ini cfg conf xml gradle lock'),
]);

/**
 * The extensions trusted inside a shell command, where a dot can also be `self.key` or
 * `e.g.`: only ones that are unmistakably files. Code is left out, since running a script
 * is not working on it.
 */
const IN_COMMANDS = new Set('md docx pptx pdf csv tsv xlsx xls parquet mp4 mov mkv avi webm m4v mp3 wav flac m4a aac ogg srt vtt png jpg jpeg gif webp svg psd'.split(' '));

export function kindOfPath(path: unknown): WorkKind | undefined {
  if (typeof path !== 'string') return undefined;
  const ext = /\.([A-Za-z0-9]{1,8})$/.exec(path.trim())?.[1].toLowerCase();
  if (!ext) return undefined;
  return BY_EXT.get(ext) ?? (languageOf(`file.${ext}`) ? 'code' : undefined);
}

/** The kinds of file a shell command names, each once. */
export function kindsInCommand(command: unknown): WorkKind[] {
  if (typeof command !== 'string') return [];
  const kinds = new Set<WorkKind>();
  for (const [, ext] of command.matchAll(/[\w\-)\]}*]\.([A-Za-z0-9]{2,8})(?=$|[\s"'`)\]:,;|&<>])/g)) {
    const key = ext.toLowerCase();
    if (IN_COMMANDS.has(key)) kinds.add(BY_EXT.get(key)!);
  }
  return [...kinds];
}

/** Calls per kind, kept by year so last year's work stays out of this year's report. */
export class Work {
  private counts = new Map<string, number>();

  add(date: string, kinds: (WorkKind | undefined)[]): void {
    for (const kind of new Set(kinds)) {
      if (!kind) continue;
      const key = `${date.slice(0, 4)}:${kind}`;
      this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
    }
  }

  /** The year's kinds, largest first; nothing when there is too little to say. */
  in(year: number, min = 20): { kind: WorkKind; calls: number; share: number }[] | undefined {
    const rows = [...this.counts]
      .filter(([key]) => key.startsWith(`${year}:`))
      .map(([key, calls]) => ({ kind: key.slice(5) as WorkKind, calls }));
    const total = rows.reduce((sum, row) => sum + row.calls, 0);
    if (total < min) return undefined;
    return rows.map((row) => ({ ...row, share: row.calls / total })).sort((a, b) => b.calls - a.calls);
  }
}
