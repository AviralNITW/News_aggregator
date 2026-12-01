import { createHash } from "node:crypto";
import { CATEGORIES, type Article, type Category } from "./types";
import { getDemoPage } from "./demo-data";

function httpsUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function cleanText(value: unknown, max: number) {
  if (typeof value !== "string") return null;
  const cleaned = value
    .replace(/<[^>]*>/g, " ")
    .replace(/\[\+\d+\s+chars\]/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
  return cleaned || null;
}

function normalizeArticle(
  raw: Record<string, unknown>,
  category: Category,
  provider: "gnews" | "newsapi",
): Article | null {
  const title = cleanText(raw.title, 500);
  const url = httpsUrl(raw.url);
  if (!title || !url || title === "[Removed]") return null;
  const sourceObj = typeof raw.source === "object" && raw.source ? (raw.source as Record<string, unknown>) : null;
  const sourceName = sourceObj ? sourceObj.name : raw.source;
  const published =
    typeof raw.publishedAt === "string" && Number.isFinite(Date.parse(raw.publishedAt))
      ? new Date(raw.publishedAt).toISOString()
      : null;
  const stable = typeof raw.id === "string" ? raw.id : url;
  const id = createHash("sha256").update(String(stable)).digest("hex").slice(0, 32);
  const rawImage = provider === "gnews" ? raw.image : raw.urlToImage;
  return {
    id,
    title,
    description: cleanText(raw.description, 4000),
    content: cleanText(raw.content, 12000),
    url,
    imageUrl: httpsUrl(rawImage),
    source: cleanText(sourceName, 200) || "Unknown source",
    category,
    publishedAt: published,
  };
}

async function fetchFromGNews(apiKey: string, category: Category, page: number) {
  const mapping = CATEGORIES.find((item) => item.id === category)!;
  const params = new URLSearchParams({
    category: mapping.provider,
    lang: process.env.GNEWS_LANGUAGE || "en",
    country: process.env.GNEWS_COUNTRY || "in",
    max: "10",
    page: String(page),
  });
  const response = await fetch(`https://gnews.io/api/v4/top-headlines?${params}`, {
    headers: { "X-Api-Key": apiKey, Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!response.ok) {
    if (response.status === 429) throw new Error("NEWS_RATE_LIMIT");
    if ([400, 401, 403].includes(response.status)) throw new Error("NEWS_KEY_REJECTED");
    throw new Error("NEWS_PROVIDER_ERROR");
  }
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || !Array.isArray((data as { articles?: unknown }).articles)) {
    throw new Error("NEWS_INVALID_RESPONSE");
  }
  const rawArticles = (data as { articles: unknown[] }).articles;
  const items = rawArticles
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map((item) => normalizeArticle(item, category, "gnews"))
    .filter((item): item is Article => item !== null);
  return { items, hasMore: rawArticles.length >= 10 && page < 100 };
}

async function fetchFromNewsApi(apiKey: string, category: Category, page: number) {
  const newsApiCategory: Record<Category, string> = {
    tech: "technology",
    finance: "business",
    global: "general",
    sports: "sports",
  };
  const params = new URLSearchParams({
    category: newsApiCategory[category],
    country: process.env.NEWSAPI_COUNTRY || "us",
    pageSize: "10",
    page: String(page),
  });
  const response = await fetch(`https://newsapi.org/v2/top-headlines?${params}`, {
    headers: { "X-Api-Key": apiKey, Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!response.ok) {
    if (response.status === 429) throw new Error("NEWS_RATE_LIMIT");
    if ([400, 401, 403].includes(response.status)) throw new Error("NEWS_KEY_REJECTED");
    throw new Error("NEWS_PROVIDER_ERROR");
  }
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || !Array.isArray((data as { articles?: unknown }).articles)) {
    throw new Error("NEWS_INVALID_RESPONSE");
  }
  const rawArticles = (data as { articles: unknown[] }).articles;
  const items = rawArticles
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map((item) => normalizeArticle(item, category, "newsapi"))
    .filter((item): item is Article => item !== null);
  return { items, hasMore: rawArticles.length >= 10 && page < 10 };
}

export async function fetchArticles(category: Category, page: number) {
  const gnewsKey = process.env.GNEWS_API_KEY?.trim();
  const newsApiKey = process.env.NEWSAPI_KEY?.trim();

  if (!gnewsKey && !newsApiKey) return getDemoPage(category, page);

  const results = await Promise.allSettled([
    ...(gnewsKey ? [fetchFromGNews(gnewsKey, category, page)] : []),
    ...(newsApiKey ? [fetchFromNewsApi(newsApiKey, category, page)] : []),
  ]);

  const fulfilled = results
    .filter((result): result is PromiseFulfilledResult<{ items: Article[]; hasMore: boolean }> => result.status === "fulfilled")
    .map((result) => result.value);

  if (fulfilled.length === 0) {
    const firstRejection = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
    throw firstRejection?.reason instanceof Error ? firstRejection.reason : new Error("NEWS_PROVIDER_ERROR");
  }

  const seen = new Set<string>();
  const merged: Article[] = [];
  for (const feed of fulfilled) {
    for (const article of feed.items) {
      if (!seen.has(article.id)) {
        seen.add(article.id);
        merged.push(article);
      }
    }
  }
  merged.sort((a, b) => Date.parse(b.publishedAt || "") - Date.parse(a.publishedAt || ""));
  const hasMore = fulfilled.some((feed) => feed.hasMore);
  return { items: merged, nextPage: hasMore ? page + 1 : null, demo: false };
}
