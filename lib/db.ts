import { MongoClient, type Collection, type Db } from "mongodb";

type SavedArticle = {
  userId: string;
  kind: "bookmark" | "history";
  articleId: string;
  article: Record<string, unknown>;
  createdAt: Date;
  readAt?: Date;
};

declare global {
  var mongoClientPromise: Promise<MongoClient> | undefined;
  var mongoIndexesPromise: Promise<void> | undefined;
}

async function getDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("DATABASE_NOT_CONFIGURED");
  if (!global.mongoClientPromise) {
    global.mongoClientPromise = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      maxPoolSize: 10,
    }).connect().catch((err) => {
      global.mongoClientPromise = undefined;
      throw err;
    });
  }
  const client = await global.mongoClientPromise;
  return client.db(process.env.MONGODB_DB || "news_aggregator");
}

async function collection(): Promise<Collection<SavedArticle>> {
  const col = (await getDb()).collection<SavedArticle>("reading_state");
  if (!global.mongoIndexesPromise) {
    global.mongoIndexesPromise = Promise.all([
      col.createIndex({ userId: 1, kind: 1, articleId: 1 }, { unique: true, name: "user_kind_article" }),
      col.createIndex({ userId: 1, kind: 1, createdAt: -1 }, { name: "user_kind_created" }),
    ]).then(() => undefined).catch((err) => {
      global.mongoIndexesPromise = undefined;
      throw err;
    });
  }
  await global.mongoIndexesPromise;
  return col;
}

export async function listSaved(userId: string, kind: "bookmark" | "history") {
  return (await collection()).find({ userId, kind } as never).sort({ createdAt: -1 }).limit(100).toArray();
}

export async function saveArticle(userId: string, kind: "bookmark" | "history", article: SavedArticle["article"]) {
  const articleId = String(article.id);
  const now = new Date();
  const col = await collection();
  if (kind === "bookmark") {
    const existing = await col.findOne({ userId, kind, articleId });
    if (!existing && (await col.countDocuments({ userId, kind })) >= 500) throw new Error("SAVED_LIMIT");
  }
  const set: Partial<SavedArticle> = { article };
  const insert: Partial<SavedArticle> = { userId, kind, articleId };
  if (kind === "history") {
    set.readAt = now;
    set.createdAt = now;
  } else {
    insert.createdAt = now;
  }
  await col.updateOne(
    { userId, kind, articleId },
    { $set: set, $setOnInsert: insert },
    { upsert: true },
  );
  if (kind === "history") {
    const expired = await col.find({ userId, kind }).sort({ createdAt: -1 }).skip(200).project({ _id: 1 }).toArray();
    if (expired.length) await col.deleteMany({ _id: { $in: expired.map((row) => row._id) } });
  }
}

export async function removeBookmark(userId: string, articleId: string) {
  await (await collection()).deleteOne({ userId, kind: "bookmark", articleId });
}

export async function clearHistory(userId: string) {
  await (await collection()).deleteMany({ userId, kind: "history" });
}
