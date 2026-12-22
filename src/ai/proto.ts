/**
 * Just enough of the protobuf wire format to pick numbers, strings and nested messages
 * out of a blob by field number, with no schema.
 */
export interface Field {
  n: number;
  /** A varint's value, or the bytes of a length-delimited field. Fixed-width fields are skipped. */
  v: number | Uint8Array;
}

/** The fields of a message; undefined when the bytes aren't a well-formed message. */
export function fields(data: Uint8Array | undefined): Field[] | undefined {
  if (!data) return undefined;
  const out: Field[] = [];
  let at = 0;
  const varint = (): number | undefined => {
    let value = 0;
    for (let i = 0; i < 10; i++) {
      if (at >= data.length) return undefined;
      const byte = data[at++];
      // Multiply, not shift: token counts and timestamps pass 32 bits.
      value += (byte & 0x7f) * 2 ** (7 * i);
      if (byte < 0x80) return value;
    }
    return undefined;
  };
  while (at < data.length) {
    const tag = varint();
    if (tag === undefined) return undefined;
    const n = Math.floor(tag / 8);
    const wire = tag % 8;
    if (n === 0) return undefined;
    if (wire === 0) {
      const v = varint();
      if (v === undefined) return undefined;
      out.push({ n, v });
    } else if (wire === 2) {
      const length = varint();
      if (length === undefined || at + length > data.length) return undefined;
      out.push({ n, v: data.subarray(at, at + length) });
      at += length;
    } else if (wire === 1 || wire === 5) {
      at += wire === 1 ? 8 : 4;
      if (at > data.length) return undefined;
    } else {
      return undefined;
    }
  }
  return out;
}

/** A nested message's or string's bytes: the first field with this number. */
export function bytes(of: Field[] | undefined, n: number): Uint8Array | undefined {
  const found = of?.find((f) => f.n === n && typeof f.v !== 'number');
  return found?.v as Uint8Array | undefined;
}

/** A number: the last field with this number, as protobuf readers take it. */
export function varint(of: Field[] | undefined, n: number): number {
  let value = 0;
  for (const f of of ?? []) if (f.n === n && typeof f.v === 'number') value = f.v;
  return value;
}

export function string(of: Field[] | undefined, n: number): string | undefined {
  const raw = bytes(of, n);
  if (!raw || raw.length === 0) return undefined;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(raw);
  } catch {
    return undefined;
  }
}
