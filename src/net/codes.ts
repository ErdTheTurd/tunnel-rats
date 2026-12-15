import { CODE_LENGTH } from './config';

/** No 0/O, 1/I/L: a code read out over a call has to survive being misheard. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function makeRoomCode(rand: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i++) out += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)];
  return out;
}

/** Upper-cases, drops anything that is not in the alphabet, and returns '' unless it is a whole code. */
export function normalizeCode(raw: string): string {
  const s = String(raw ?? '')
    .toUpperCase()
    .split('')
    .filter((c) => CODE_ALPHABET.includes(c))
    .join('');
  return s.length === CODE_LENGTH ? s : '';
}

/** A nickname is capital letters, digits and single spaces, 10 long at most. Nothing else survives. */
export function sanitizeName(raw: string): string {
  const s = String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/ +/g, ' ')
    .trim()
    .slice(0, 10)
    .trim();
  return s;
}

export function defaultName(rand: () => number = Math.random): string {
  return `RAT ${1 + Math.floor(rand() * 99)}`;
}

/** A fresh id for this tab and this session only. Never stored, never tied to anything else. */
export function randomId(rand: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < 10; i++) out += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rand() * 36)];
  return out;
}

export const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{10}$/.test(v);

/** Gates sends: at most `hz` per second, and never two inside one interval. */
export class RateLimiter {
  private next = 0;
  constructor(private readonly hz: number) {}
  ready(nowMs: number): boolean {
    if (nowMs < this.next) return false;
    this.next = nowMs + 1000 / this.hz;
    return true;
  }
}

export const q16 = (v: number): number => Math.round(v * 16);
export const dq16 = (v: number): number => v / 16;
export const qAngle = (a: number): number => {
  const t = (((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);
  return Math.round(t * 255) & 255;
};
export const dqAngle = (v: number): number => (v / 255) * Math.PI * 2;
