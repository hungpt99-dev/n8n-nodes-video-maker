/**
 * Auth helpers that work on both the Edge runtime (middleware) and Node (route handlers).
 * Uses only Web Crypto + TextEncoder, no Node-only modules.
 */

export const SESSION_COOKIE = 'vm_admin_session';
export const SESSION_HOURS = 8;

const encoder = new TextEncoder();

function secret(): string {
  return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD || '';
}

export function authConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD);
}

async function sha256Buffer(value: string): Promise<ArrayBuffer> {
  return globalThis.crypto.subtle.digest('SHA-256', encoder.encode(value));
}

async function hmac(keyMaterial: string, data: string): Promise<ArrayBuffer> {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    await sha256Buffer(keyMaterial),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(data));
}

function toBytes(value: ArrayBuffer | Uint8Array): Uint8Array {
  return value instanceof Uint8Array ? value : new Uint8Array(value);
}

function timingSafeEqual(a: ArrayBuffer | Uint8Array, b: ArrayBuffer | Uint8Array): boolean {
  const x = toBytes(a);
  const y = toBytes(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x[i] ^ y[i];
  return diff === 0;
}

function base64UrlEncode(value: ArrayBuffer | Uint8Array): string {
  const bytes = toBytes(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const pad = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(pad));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

export async function passwordMatches(input: string): Promise<boolean> {
  if (!authConfigured()) return false;
  const expected = await hmac(process.env.ADMIN_PASSWORD as string, 'password-check');
  const actual = await hmac(input, 'password-check');
  return timingSafeEqual(expected, actual);
}

export async function apiKeyMatches(key: string | null | undefined): Promise<boolean> {
  if (!process.env.ADMIN_API_KEY || !key) return false;
  const expected = await hmac(process.env.ADMIN_API_KEY, 'apikey-check');
  const actual = await hmac(key, 'apikey-check');
  return timingSafeEqual(expected, actual);
}

export function apiKeyFromRequest(req: Request): string | null {
  const direct = req.headers.get('x-api-key');
  if (direct) return direct;
  const auth = req.headers.get('authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim() || null;
  return null;
}

export async function createSessionToken(): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_HOURS * 3600;
  const payload = `v1.${exp}`;
  const signature = await hmac(secret(), payload);
  return `${payload}.${base64UrlEncode(signature)}`;
}

export async function verifySessionToken(token?: string | null): Promise<boolean> {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;

  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return false;

  const expected = await hmac(secret(), `${parts[0]}.${parts[1]}`);
  return timingSafeEqual(expected, base64UrlDecode(parts[2]));
}

export async function isAuthed(req: Request): Promise<boolean> {
  if (!authConfigured()) return true;
  if (await apiKeyMatches(apiKeyFromRequest(req))) return true;

  const cookie = req.headers.get('cookie') || '';
  const match = cookie.split(';').find((c) => c.trim().startsWith(`${SESSION_COOKIE}=`));
  const token = match ? decodeURIComponent(match.split('=').slice(1).join('=')) : null;
  return verifySessionToken(token);
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_HOURS * 60 * 60,
  };
}
