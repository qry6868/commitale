/**
 * Writes src/render/qr.ts: the QR code for the project's address, worked out once and
 * kept as rows of 0s and 1s, so share images can carry it without a QR library at run
 * time. Run it again only if the address changes:
 *
 *   node scripts/embed-qr.ts
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import qrcode from 'qrcode-generator';

const URL_TEXT = 'https://github.com/qry6868/commitale';

// Type 0 picks the smallest code that fits; level M survives the recompression images get when shared.
const code = qrcode(0, 'M');
code.addData(URL_TEXT);
code.make();
const size = code.getModuleCount();
const rows = Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => (code.isDark(row, col) ? '1' : '0')).join(''));

const source = `// Written by scripts/embed-qr.ts: do not edit by hand.

/** Where the QR code on share images leads. */
export const PROJECT_URL = '${URL_TEXT}';
/** The same address as people type it. */
export const PROJECT_LINK = '${URL_TEXT.replace('https://', '')}';

/** The QR code for PROJECT_URL (level M), one string per row, 1 for a dark module. */
const MODULES = [
${rows.map((row) => `  '${row}',`).join('\n')}
];

/**
 * The code as SVG, on a white tile with the quiet margin scanners need. \`size\` is the
 * tile's side. The modules stay black on white whatever the poster's colours: a code
 * that matches the palette but doesn't scan is no use.
 */
export function qrCode(x: number, y: number, size: number, radius = Math.round(size * 0.1)): string {
  const quiet = 2;
  const unit = size / (MODULES.length + quiet * 2);
  let path = '';
  MODULES.forEach((row, r) => {
    // One rectangle per run of dark modules, to keep the markup short.
    for (const run of row.matchAll(/1+/g)) path += \`M\${run.index + quiet} \${r + quiet}h\${run[0].length}v1h-\${run[0].length}z\`;
  });
  return \`<rect x="\${x}" y="\${y}" width="\${size}" height="\${size}" rx="\${radius}" fill="#fff"/><path transform="translate(\${x} \${y}) scale(\${+unit.toFixed(4)})" d="\${path}" fill="#111"/>\`;
}
`;

writeFileSync(fileURLToPath(new URL('../src/render/qr.ts', import.meta.url)), source);
console.log(`Wrote src/render/qr.ts: a ${size}×${size} code for ${URL_TEXT}`);
