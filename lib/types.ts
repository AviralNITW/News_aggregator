export type Category = "tech" | "finance" | "global" | "sports";

export type Article = {
  id: string;
  title: string;
  description: string | null;
  content: string | null;
  url: string;
  imageUrl: string | null;
  source: string;
  category: Category;
  publishedAt: string | null;
};

export const CATEGORIES: { id: Category; label: string; provider: string }[] = [
  { id: "tech", label: "Technology", provider: "technology" },
  { id: "finance", label: "Finance", provider: "business" },
  { id: "global", label: "Global", provider: "world" },
  { id: "sports", label: "Sports", provider: "sports" },
];
