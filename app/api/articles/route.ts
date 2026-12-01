import { z } from "zod";
import { fetchArticles } from "@/lib/news";
import { allowRequest } from "@/lib/security";
import { getUserId } from "@/lib/session";
import { jsonError } from "@/lib/validation";

export const runtime = "nodejs";
const querySchema = z.object({ category: z.enum(["tech", "finance", "global", "sports"]), page: z.coerce.number().int().min(1).max(100) });

export async function GET(request: Request) {
  const userId = await getUserId().catch(() => null);
  if (!userId) return jsonError("Session expired. Refresh the page to continue.", 401);
  if (!allowRequest(`feed:${userId}`, 90)) return jsonError("Too many feed requests. Please wait a moment.", 429);
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({ category: url.searchParams.get("category"), page: url.searchParams.get("page") ?? "1" });
  if (!parsed.success) return jsonError("Invalid category or page.", 400);
  try {
    const result = await fetchArticles(parsed.data.category, parsed.data.page);
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "NEWS_PROVIDER_ERROR";
    const status = message === "NEWS_RATE_LIMIT" ? 429 : message === "NEWS_KEY_REJECTED" ? 503 : 502;
    const detail = message === "NEWS_RATE_LIMIT" ? "The news provider is busy. Try again shortly."
      : message === "NEWS_KEY_REJECTED" ? "The GNews key was rejected. Check GNEWS_API_KEY in your local environment."
      : "News is temporarily unavailable. Please retry.";
    return jsonError(detail, status);
  }
}
