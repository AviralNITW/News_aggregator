import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "news_session";
let developmentSecret: string | undefined;

function getSecret() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must contain at least 32 characters in production.");
  developmentSecret ??= randomBytes(32).toString("hex");
  return developmentSecret;
}

function sign(payload: string) { return createHmac("sha256", getSecret()).update(payload).digest("base64url"); }

export function createSessionToken() {
  const payload = `${randomBytes(24).toString("base64url")}.${Date.now() + 1000 * 60 * 60 * 24 * 30}`;
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string | undefined): string | null {
  if (!token || token.length > 300) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || !/^\d+$/.test(parts[1])) return null;
  const payload = `${parts[0]}.${parts[1]}`;
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(parts[2]);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  if (Number(parts[1]) < Date.now()) return null;
  return parts[0];
}

export async function getUserId() {
  const jar = await cookies();
  return verifySessionToken(jar.get(COOKIE)?.value);
}

export const sessionCookieName = COOKIE;
