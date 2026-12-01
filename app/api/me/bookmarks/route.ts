import { z } from "zod";
import { listSaved, removeBookmark, saveArticle } from "@/lib/db";
import { allowRequest, isSameOrigin } from "@/lib/security";
import { getUserId } from "@/lib/session";
import { articleSchema, jsonError, readJson } from "@/lib/validation";

export const runtime = "nodejs";
const idSchema = z.string().regex(/^[a-f0-9]{32}$/);
export async function GET() {
  const userId = await getUserId().catch(() => null);
  if (!userId) return jsonError("Session expired. Refresh the page to continue.", 401);
  if (!allowRequest(`bookmark-read:${userId}`, 60) || !allowRequest("bookmark-read:app-global", 600)) return jsonError("Too many requests. Please wait a moment.", 429);
  try {
    const rows = await listSaved(userId, "bookmark");
    return Response.json({ items: rows.map((row) => row.article) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch { return jsonError("Bookmarks are unavailable. Configure MongoDB and try again.", 503); }
}
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Request origin is not allowed.", 403);
  const userId = await getUserId().catch(() => null);
  if (!userId) return jsonError("Session expired. Refresh the page to continue.", 401);
  if (!allowRequest(`bookmark-write:${userId}`, 30) || !allowRequest("bookmark-write:app-global", 300)) return jsonError("Too many bookmark changes. Please wait a moment.", 429);
  try {
    const body = z.object({ article: articleSchema }).safeParse(await readJson(request));
    if (!body.success) return jsonError("Invalid article data.", 400);
    await saveArticle(userId, "bookmark", body.data.article as unknown as Record<string, unknown>);
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "SAVED_LIMIT") return jsonError("Your reading list has reached its 500 story limit.", 409);
    if (error instanceof Error && error.message === "BODY_TOO_LARGE") return jsonError("Request is too large.", 413);
    if (error instanceof Error && error.message === "INVALID_JSON") return jsonError("Invalid JSON body.", 400);
    return jsonError("Bookmarks are unavailable. Configure MongoDB and try again.", 503);
  }
}
export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Request origin is not allowed.", 403);
  const userId = await getUserId().catch(() => null);
  if (!userId) return jsonError("Session expired. Refresh the page to continue.", 401);
  if (!allowRequest(`bookmark-delete:${userId}`, 60) || !allowRequest("bookmark-delete:app-global", 600)) return jsonError("Too many bookmark changes. Please wait a moment.", 429);
  const id = idSchema.safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return jsonError("Invalid article ID.", 400);
  try { await removeBookmark(userId, id.data); return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } }); }
  catch { return jsonError("Bookmarks are unavailable. Configure MongoDB and try again.", 503); }
}
