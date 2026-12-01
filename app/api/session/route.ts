import { NextResponse } from "next/server";
import { createSessionToken, sessionCookieName, verifySessionToken } from "@/lib/session";
import { isSameOrigin } from "@/lib/security";
import { jsonError } from "@/lib/validation";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Request origin is not allowed.", 403);
  try {
    const jar = await cookies();
    if (verifySessionToken(jar.get(sessionCookieName)?.value)) return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    const token = createSessionToken();
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(sessionCookieName, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return response;
  } catch { return jsonError("Session service is unavailable.", 503); }
}
