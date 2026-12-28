// What a link carries, packed as short as possible: kind, version, content,
// checksum, in letters and digits that mail programs leave alone.
//
//   https://…/shared#o1<content><checksum>
//
// It comes after the #, so the browser never sends it to the web server: what
// is in an offer stays between the sender and the reader.
import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';

/** o: an offer for a client; p: how to pack one box; r: the answer of a client. */
export type LinkKind = 'o' | 'p' | 'r';

export type Opened =
  | { state: 'ok'; kind: LinkKind; content: unknown }
  /** Cut or changed on the way. */
  | { state: 'damaged' }
  /** Made by a newer version of the app. */
  | { state: 'unknown' }
  /** No link at all. */
  | { state: 'none' };

const VERSION = '1';
const CHECK_LENGTH = 4;
/** Far above any real link (100 products with long names: under 5 000), far below what could freeze a page. */
const MAX_LINK = 12_000;
const MAX_CONTENT = 300_000;

const toBase64url = (bytes: Uint8Array): string =>
  btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

const fromBase64url = (text: string): Uint8Array =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** 24 bits of FNV-1a: enough to notice a link that was cut or mistyped. Not a protection against forgery. */
const checksum = (text: string): string => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  hash = (hash >>> 24) ^ (hash & 0xffffff);
  return Array.from({ length: CHECK_LENGTH }, (_, i) => ALPHABET[(hash >>> (6 * i)) & 63]).join('');
};

export const seal = (kind: LinkKind, content: unknown): string => {
  const body = `${kind}${VERSION}${toBase64url(deflateSync(strToU8(JSON.stringify(content)), { level: 9, mem: 12 }))}`;
  return body + checksum(body);
};

/** `text` is what follows the #. Whatever was glued behind it by a mail program is ignored. */
export const open = (text: string): Opened => {
  const [clean = ''] = /^[A-Za-z0-9_-]*/.exec(text.replace(/^#/, '')) ?? [];
  const [, kind, version] = /^([opr])(\d)/.exec(clean) ?? [];
  if (!kind) return { state: 'none' };
  if (version !== VERSION) return { state: 'unknown' };
  if (clean.length > MAX_LINK) return { state: 'damaged' };
  // A dash or an underscore typed after the link is a valid letter: try without the last ones too.
  for (let end = clean.length; end >= clean.length - 2 && end > CHECK_LENGTH + 2; end--) {
    const body = clean.slice(0, end - CHECK_LENGTH);
    if (checksum(body) !== clean.slice(end - CHECK_LENGTH, end)) continue;
    try {
      const bytes = inflateSync(fromBase64url(body.slice(2)));
      if (bytes.length > MAX_CONTENT) return { state: 'damaged' };
      return { state: 'ok', kind: kind as LinkKind, content: JSON.parse(strFromU8(bytes)) };
    } catch {
      return { state: 'damaged' };
    }
  }
  return { state: 'damaged' };
};

/** Does this address open something sent by a link, rather than the seller's screens? */
export const isLink = (hash: string): boolean => /^#[opr]\d[A-Za-z0-9_-]{6,}/.test(hash);

/** The full address, on the site the app runs on. */
export const addressOf = (sealed: string): string => `${window.location.origin}/shared#${sealed}`;
