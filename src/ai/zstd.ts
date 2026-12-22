import * as zlib from 'node:zlib';

/** Node gained Zstandard in 22.15; older ones can't read compressed logs. */
const decompress = (zlib as { zstdDecompressSync?: (data: Uint8Array) => Buffer }).zstdDecompressSync;

export const canReadZstd = typeof decompress === 'function';

const FRAME = 0xfd2fb528;
const SKIPPABLE = 0x184d2a50;

/**
 * A log is one Zstandard frame per write, back to back, and Node's decoder stops after
 * the first frame it is given. So find where each frame ends (walking its block headers,
 * per RFC 8878) and decode them one at a time. A cut-off last frame, as in a log still
 * being written, ends the walk; what came before it still counts.
 */
export function* zstdFrames(data: Buffer): Generator<Buffer> {
  let at = 0;
  while (at + 8 <= data.length) {
    const magic = data.readUInt32LE(at);
    if ((magic & 0xfffffff0) >>> 0 === SKIPPABLE) {
      at += 8 + data.readUInt32LE(at + 4);
      continue;
    }
    if (magic !== FRAME) return;
    const end = frameEnd(data, at);
    if (end === undefined) return;
    yield data.subarray(at, end);
    at = end;
  }
}

function frameEnd(data: Buffer, start: number): number | undefined {
  const descriptor = data[start + 4];
  const contentSizeFlag = descriptor >> 6;
  const singleSegment = (descriptor >> 5) & 1;
  const hasChecksum = (descriptor >> 2) & 1;
  const dictionaryIdBytes = [0, 1, 2, 4][descriptor & 3];
  // The content size takes 0 bytes (1 in a single-segment frame), 2, 4 or 8.
  const contentSizeBytes = contentSizeFlag === 0 ? singleSegment : 1 << contentSizeFlag;
  let at = start + 5 + (singleSegment ? 0 : 1) + dictionaryIdBytes + contentSizeBytes;
  for (;;) {
    if (at + 3 > data.length) return undefined;
    const header = data.readUIntLE(at, 3);
    const type = (header >> 1) & 3;
    if (type === 3) return undefined;
    // A run-length block stores one byte, whatever size it expands to.
    at += 3 + (type === 1 ? 1 : header >>> 3);
    if (header & 1) break;
  }
  at += hasChecksum ? 4 : 0;
  return at <= data.length ? at : undefined;
}

/** The text of every whole frame, in order; stops at the first frame that won't decode. */
export function* zstdText(data: Buffer): Generator<string> {
  if (!decompress) return;
  const decoder = new TextDecoder();
  for (const frame of zstdFrames(data)) {
    let plain: Buffer;
    try {
      plain = decompress(frame);
    } catch {
      break;
    }
    yield decoder.decode(plain, { stream: true });
  }
  yield decoder.decode();
}
