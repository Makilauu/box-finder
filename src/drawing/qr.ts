import { encodeQR } from 'qr';

/** The most a QR code can hold, in characters, with the correction used here. */
const LONGEST = 2331;

/** A QR code as one SVG path on a grid of `side` squares, without the white margin around it. null when the text is too long for a code. */
export const qrPath = (text: string): { side: number; path: string } | null => {
  if (new TextEncoder().encode(text).length > LONGEST) return null;
  // The library insists on a white margin of one square at least: taken off here.
  const rows = encodeQR(text, 'raw', { ecc: 'medium', border: 1 }).slice(1, -1).map((row) => row.slice(1, -1));
  const path = rows.map((row, y) =>
    row.map((dark, x) => {
      if (!dark || row[x - 1]) return ''; // drawn with the run of dark squares it belongs to
      const end = row.findIndex((next, i) => i > x && !next);
      return `M${x} ${y}h${(end < 0 ? row.length : end) - x}v1H${x}z`;
    }).join('')).join('');
  return { side: rows.length, path };
};
