// Written by scripts/embed-qr.ts: do not edit by hand.

/** Where the QR code on share images leads. */
export const PROJECT_URL = 'https://github.com/qry6868/commitale';
/** The same address as people type it. */
export const PROJECT_LINK = 'github.com/qry6868/commitale';

/** The QR code for PROJECT_URL (level M), one string per row, 1 for a dark module. */
const MODULES = [
  '11111110001100111100101111111',
  '10000010110101101100101000001',
  '10111010100001011010001011101',
  '10111010110110001111001011101',
  '10111010000100001101101011101',
  '10000010010000000010001000001',
  '11111110101010101010101111111',
  '00000000111100101011000000000',
  '10000010101000000110111001110',
  '11010100011111010001010110110',
  '11011111010001111100100010000',
  '01101000010011000010010001000',
  '00101011010011011011001100001',
  '10001100100110011101101110011',
  '10111010000000010010110011100',
  '01011100010000000011000110101',
  '01011111011110011111010101100',
  '11011000000101111111001110111',
  '11010010111100010001000011001',
  '10011100110011000000101000000',
  '10101111111010100101111110111',
  '00000000101010110010100011000',
  '11111110010110011111101011100',
  '10000010000010101001100010000',
  '10111010001111101001111111001',
  '10111010010001111111110001101',
  '10111010001001111101111111110',
  '10000010010001100000001101101',
  '11111110100000100101001110100',
];

/**
 * The code as SVG, on a white tile with the quiet margin scanners need. `size` is the
 * tile's side. The modules stay black on white whatever the poster's colours: a code
 * that matches the palette but doesn't scan is no use.
 */
export function qrCode(x: number, y: number, size: number, radius = Math.round(size * 0.1)): string {
  const quiet = 2;
  const unit = size / (MODULES.length + quiet * 2);
  let path = '';
  MODULES.forEach((row, r) => {
    // One rectangle per run of dark modules, to keep the markup short.
    for (const run of row.matchAll(/1+/g)) path += `M${run.index + quiet} ${r + quiet}h${run[0].length}v1h-${run[0].length}z`;
  });
  return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${radius}" fill="#fff"/><path transform="translate(${x} ${y}) scale(${+unit.toFixed(4)})" d="${path}" fill="#111"/>`;
}
