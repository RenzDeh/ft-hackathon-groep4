import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "admin_session";
export const ADMIN_SESSION_SECONDS = 12 * 60 * 60;
export const MIN_PIN_LENGTH = 4;

function adminPin(): string | null {
  const pin = process.env.ADMIN_PIN?.trim();
  return pin && pin.length >= MIN_PIN_LENGTH ? pin : null;
}

export function isPinConfigured(): boolean {
  return adminPin() !== null;
}

function sameText(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function checkPin(input: string): boolean {
  const pin = adminPin();
  return pin !== null && sameText(input.trim(), pin);
}

function sign(expires: number, pin: string): string {
  return createHmac("sha256", pin).update(`admin:${expires}`).digest("base64url");
}

export function createSessionToken(now: number = Date.now()): string | null {
  const pin = adminPin();
  if (!pin) return null;
  const expires = now + ADMIN_SESSION_SECONDS * 1000;
  return `${expires}.${sign(expires, pin)}`;
}

export function verifySessionToken(token: string | undefined, now: number = Date.now()): boolean {
  const pin = adminPin();
  if (!pin || !token) return false;
  const [expiresText, signature] = token.split(".");
  const expires = Number(expiresText);
  if (!Number.isFinite(expires) || expires <= now || !signature) return false;
  return sameText(signature, sign(expires, pin));
}

export async function isAdmin(): Promise<boolean> {
  const store = await cookies();
  return verifySessionToken(store.get(ADMIN_COOKIE)?.value);
}

/** When the valid admin session of this request ends (ms), or null without one. */
export async function adminSessionExpires(now: number = Date.now()): Promise<number | null> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE)?.value;
  return verifySessionToken(token, now) ? Number(token?.split(".")[0]) : null;
}

export function unauthorized() {
  return Response.json({ ok: false, message: "Enter the admin PIN first", errors: [] }, { status: 401 });
}
