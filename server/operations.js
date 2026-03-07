import crypto from "crypto";

export async function createCollection(client, name, vectorSize, distance = "Cosine", onDisk = false) {
  await client.createCollection(name, vectorSize, distance, onDisk);
  return { message: `Collection '${name}' created successfully` };
}

export async function deleteCollection(client, name) {
  await client.deleteCollection(name);
  return { message: `Collection '${name}' deleted successfully` };
}

export async function ensureCollection(client, collectionName, getEmbeddingFn) {
  const collections = await client.listCollections();
  const exists = collections.some((c) => c.name === collectionName);

  if (!exists) {
    const testEmbedding = await getEmbeddingFn("test");
    const vectorSize = testEmbedding.length;
    try {
      await client.createCollection(collectionName, vectorSize);
    } catch (err) {
      if (!err.message?.includes("already exists")) throw err;
    }
  }
}

export async function semanticStore(client, { text, metadata = {}, collection, getEmbeddingFn }) {
  await ensureCollection(client, collection, getEmbeddingFn);

  const embedding = await getEmbeddingFn(text);
  const id = crypto.randomUUID();

  await client.upsert(collection, [
    {
      id,
      vector: embedding,
      payload: {
        text,
        created_at: new Date().toISOString(),
        ...metadata,
      },
    },
  ]);

  return { id, message: "Text stored successfully" };
}

export async function semanticSearch(client, { query, limit = 5, collection, filter = null, getEmbeddingFn }) {
  await ensureCollection(client, collection, getEmbeddingFn);

  const queryEmbedding = await getEmbeddingFn(query);
  const results = await client.search(collection, queryEmbedding, limit, filter);

  return results.map((r) => ({
    id: r.id,
    score: r.score,
    text: r.payload?.text,
    metadata: r.payload
      ? Object.fromEntries(Object.entries(r.payload).filter(([k]) => k !== "text"))
      : null,
  }));
}

export async function upsertPoints(client, collection, points, wait = true) {
  await client.upsert(collection, points, wait);
  return { message: `${points.length} point(s) upserted successfully` };
}

export async function deletePoints(client, collection, ids = null, filter = null) {
  if (!ids && !filter) throw new Error("Either ids or filter must be provided");
  await client.deletePoints(collection, ids, filter);
  return { message: "Points deleted successfully" };
}

export async function countPoints(client, collection, filter = null, exact = false) {
  const count = await client.countPoints(collection, filter, exact);
  return { count };
}
