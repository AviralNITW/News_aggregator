import { answerQuestion } from "@/lib/assistant";
import { allowRequest, isSameOrigin } from "@/lib/security";
import { getUserId } from "@/lib/session";
import { jsonError, readJson, questionSchema } from "@/lib/validation";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError("Request origin is not allowed.", 403);
  const userId = await getUserId().catch(() => null);
  if (!userId) return jsonError("Session expired. Refresh the page to continue.", 401);
  if (!allowRequest(`question:${userId}`, 8) || !allowRequest("question:app-global", 40)) return jsonError("Question limit reached. Please wait a minute.", 429);
  try {
    const body = questionSchema.safeParse(await readJson(request));
    if (!body.success) return jsonError("Enter a question about the available article text.", 400);
    return Response.json(await answerQuestion(body.data.article, body.data.question), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "BODY_TOO_LARGE") return jsonError("Request is too large.", 413);
    if (error instanceof Error && error.message === "INVALID_JSON") return jsonError("Invalid JSON body.", 400);
    const rate = error instanceof Error && error.message === "AI_RATE_LIMIT";
    return jsonError(rate ? "Gemini is rate limited. Try again shortly." : "Question service is temporarily unavailable.", rate ? 429 : 502);
  }
}
