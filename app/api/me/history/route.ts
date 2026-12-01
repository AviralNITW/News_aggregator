import { z } from "zod";
import { listSaved, saveArticle } from "@/lib/db";
import { allowRequest, isSameOrigin } from "@/lib/security";
import { getUserId } from "@/lib/session";
import { articleSchema, jsonError, readJson } from "@/lib/validation";

export const runtime = "nodejs";
export async function GET() {
  const userId = await getUserId().catch(() => null);
  if (!userId) return jsonError("Session expired. Refresh the page to continue.", 401);
  if (!allowRequest(`history-read:${userId}`, 60) || !allowRequest("history-read:app-global", 600)) return jsonError("Too many requests. Please wait a moment.", 429);
  try {
    const rows = await listSaved(userId, "history");
    return Response.json({ items: rows.map((row) => row.article) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch { return jsonError("Reading history is unavailable. Configure MongoDB and try again.", 503); }
}
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Request origin is not allowed.", 403);
  const userId = await getUserId().catch(() => null);
  if (!userId) return jsonError("Session expired. Refresh the page to continue.", 401);
  if (!allowRequest(`history-write:${userId}`, 60) || !allowRequest("history-write:app-global", 600)) return jsonError("Too many history updates. Please wait a moment.", 429);
  try {
    const body = z.object({ article: articleSchema }).safeParse(await readJson(request));
    if (!body.success) return jsonError("Invalid article data.", 400);
    await saveArticle(userId, "history", body.data.article as unknown as Record<string, unknown>);
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "BODY_TOO_LARGE") return jsonError("Request is too large.", 413);
    if (error instanceof Error && error.message === "INVALID_JSON") return jsonError("Invalid JSON body.", 400);
    return jsonError("Reading history is unavailable. Configure MongoDB and try again.", 503);
  }
}
