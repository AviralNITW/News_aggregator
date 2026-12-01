import { z } from "zod";

export const articleSchema = z.object({
  id: z.string().min(1).max(500), title: z.string().min(1).max(500),
  description: z.string().max(4000).nullable(), content: z.string().max(20000).nullable(),
  url: z.string().url().max(2048).refine((value) => new URL(value).protocol === "https:"),
  imageUrl: z.string().url().max(2048).nullable().refine((value) => value === null || new URL(value).protocol === "https:"),
  source: z.string().min(1).max(200), category: z.enum(["tech", "finance", "global", "sports"]),
  publishedAt: z.string().datetime().nullable(),
});
export const questionSchema = z.object({ article: articleSchema, question: z.string().trim().min(3).max(500) });
export const summarizeSchema = z.object({ article: articleSchema });
export const discoverSchema = z.object({ prompt: z.string().trim().min(3).max(300) });

export async function readJson(request: Request, maxBytes = 28_000): Promise<unknown> {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > maxBytes) throw new Error("BODY_TOO_LARGE");
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().startsWith("application/json")) throw new Error("INVALID_JSON");
  if (!request.body) throw new Error("INVALID_JSON");
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) { await reader.cancel(); throw new Error("BODY_TOO_LARGE"); }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally { reader.releaseLock(); }
  try { return JSON.parse(text); } catch { throw new Error("INVALID_JSON"); }
}

export function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}
