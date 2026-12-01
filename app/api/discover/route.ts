import { discoverTopic } from "@/lib/assistant";
import { allowRequest, isSameOrigin } from "@/lib/security";
import { getUserId } from "@/lib/session";
import { discoverSchema, jsonError, readJson } from "@/lib/validation";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Request origin is not allowed.", 403);
  const userId = await getUserId().catch(() => null);
  if (!userId) return jsonError("Session expired. Refresh the page to continue.", 401);
  if (!allowRequest(`discover:${userId}`, 8) || !allowRequest("discover:app-global", 40)) return jsonError("Suggestion limit reached. Please wait a minute.", 429);
  try {
    const body = discoverSchema.safeParse(await readJson(request, 2000));
    if (!body.success) return jsonError("Describe a topic in a few words.", 400);
    return Response.json(await discoverTopic(body.data.prompt), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "BODY_TOO_LARGE") return jsonError("Request is too large.", 413);
    if (error instanceof Error && error.message === "INVALID_JSON") return jsonError("Invalid JSON body.", 400);
    return jsonError("Topic discovery is temporarily unavailable.", 502);
  }
}
