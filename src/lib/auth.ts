import crypto from "crypto";
import { cookies } from "next/headers";
import { TEST_RETURN_COOKIE } from "./constants";

export const SESSION_COOKIE_NAME = "lastlap_session";

function getSecret(): string {
  return process.env.SESSION_SECRET || "dev-secret-last-lap-2026-swim-club-key";
}

const RESET_PIN_PREFIX = "RESET:";

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(pin, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

export function hashResetPin(pin: string): string {
  return `${RESET_PIN_PREFIX}${hashPin(pin)}`;
}

export function isPinResetRequired(storedHash: string): boolean {
  return typeof storedHash === "string" && storedHash.startsWith(RESET_PIN_PREFIX);
}

export function verifyPin(pin: string, storedHash: string): boolean {
  const normalized = isPinResetRequired(storedHash)
    ? storedHash.slice(RESET_PIN_PREFIX.length)
    : storedHash;
  const parts = normalized.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(pin, salt, 32);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export interface SessionPayload {
  userId: string;
  name: string;
  isAdmin: boolean;
  exp: number;
}

export function createSessionToken(payload: Omit<SessionPayload, "exp">): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 30, // 30 days
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const [encoded, sig] = token.split(".");
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac("sha256", getSecret())
      .update(encoded)
      .digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.userId || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function setSessionCookie(payload: Omit<SessionPayload, "exp">): Promise<void> {
  const token = createSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.VERCEL === "1",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

// ============================================================
// 테스트 모드 복귀 쿠키 (김민재 관리자 → 숨김 테스트 계정 → 원래 계정)
// 원래 관리자 userId를 HMAC으로 서명해 HttpOnly 쿠키에 담는다. 서명이 없거나
// 만료된 쿠키로는 관리자 세션을 되살릴 수 없으므로, 외부에서 이 쿠키를 위조해
// 관리자 권한을 가져갈 수 없다.
// ============================================================

const RETURN_TOKEN_PREFIX = "admin-return:";

export interface ReturnPayload {
  userId: string;
  exp: number;
}

function signReturnPayload(encoded: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(`${RETURN_TOKEN_PREFIX}${encoded}`)
    .digest("base64url");
}

export function createReturnToken(userId: string, maxAgeSeconds: number): string {
  const payload: ReturnPayload = {
    userId,
    exp: Date.now() + maxAgeSeconds * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${signReturnPayload(encoded)}`;
}

export function verifyReturnToken(token: string): ReturnPayload | null {
  try {
    const [encoded, sig] = token.split(".");
    if (!encoded || !sig) return null;
    const expectedSig = signReturnPayload(encoded);
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (
      sigBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return null;
    }
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as ReturnPayload;
    if (!parsed?.userId || !parsed?.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function setReturnCookie(userId: string, maxAgeSeconds: number): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(TEST_RETURN_COOKIE, createReturnToken(userId, maxAgeSeconds), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.VERCEL === "1",
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

export async function getReturnUserId(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(TEST_RETURN_COOKIE)?.value;
  if (!token) return null;
  return verifyReturnToken(token)?.userId || null;
}

export async function clearReturnCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(TEST_RETURN_COOKIE);
}
