import { describe, expect, test } from "bun:test";
import {
  createCollection,
  deleteCollection,
  deletePoints,
  upsertPoints,
  semanticSearch,
  semanticStore,
  countPoints,
} from "../../index.js";

function mockClient(overrides = {}) {
  return {
    listCollections: async () => [],
    createCollection: async () => {},
    deleteCollection: async () => {},
    upsert: async () => {},
    deletePoints: async () => {},
    countPoints: async () => "0",
    search: async () => [],
    ...overrides,
  };
}

describe("createCollection", () => {
  test("returns success message", async () => {
    const client = mockClient();
    const result = await createCollection(client, "test-coll", 128, "Cosine", false);
    expect(result.message).toBe("Collection 'test-coll' created successfully");
  });
});

describe("deleteCollection", () => {
  test("returns success message", async () => {
    const client = mockClient();
    const result = await deleteCollection(client, "test-coll");
    expect(result.message).toBe("Collection 'test-coll' deleted successfully");
  });
});

describe("upsertPoints", () => {
  test("returns count in message", async () => {
    const client = mockClient();
    const points = [
      { id: 1, vector: [0.1], payload: {} },
      { id: 2, vector: [0.2], payload: {} },
    ];
    const result = await upsertPoints(client, "coll", points, true);
    expect(result.message).toBe("2 point(s) upserted successfully");
  });
});

describe("deletePoints", () => {
  test("throws when neither ids nor filter provided", async () => {
    const client = mockClient();
    await expect(deletePoints(client, "coll", null, null)).rejects.toThrow(
      "Either ids or filter must be provided",
    );
  });

  test("succeeds with ids", async () => {
    const client = mockClient();
    const result = await deletePoints(client, "coll", [1, 2], null);
    expect(result.message).toBe("Points deleted successfully");
  });

  test("succeeds with filter", async () => {
    const client = mockClient();
    const result = await deletePoints(client, "coll", null, { must: [] });
    expect(result.message).toBe("Points deleted successfully");
  });
});

describe("countPoints", () => {
  test("returns count from client", async () => {
    const client = mockClient({ countPoints: async () => "42" });
    const result = await countPoints(client, "coll", null, true);
    expect(result.count).toBe("42");
  });
});

describe("semanticSearch result mapping", () => {
  test("maps search results to expected shape", async () => {
    const client = mockClient({
      search: async () => [
        {
          id: "abc",
          score: 0.95,
          payload: { text: "hello world", category: "greeting" },
        },
      ],
    });
    const getEmbeddingFn = async () => [0.1, 0.2, 0.3];

    const results = await semanticSearch(client, {
      query: "test",
      limit: 5,
      collection: "coll",
      getEmbeddingFn,
    });

    expect(results).toHaveLength(1);
    expect(results[0].id).toBe("abc");
    expect(results[0].score).toBe(0.95);
    expect(results[0].text).toBe("hello world");
    expect(results[0].metadata).toEqual({ category: "greeting" });
  });

  test("excludes text from metadata", async () => {
    const client = mockClient({
      search: async () => [
        {
          id: "1",
          score: 0.5,
          payload: { text: "some text", created_at: "2024-01-01", tag: "test" },
        },
      ],
    });
    const getEmbeddingFn = async () => [0.1];

    const results = await semanticSearch(client, {
      query: "q",
      collection: "coll",
      getEmbeddingFn,
    });

    expect(results[0].text).toBe("some text");
    expect(results[0].metadata.text).toBeUndefined();
    expect(results[0].metadata.created_at).toBe("2024-01-01");
    expect(results[0].metadata.tag).toBe("test");
  });

  test("handles null payload", async () => {
    const client = mockClient({
      search: async () => [{ id: "1", score: 0.5, payload: null }],
    });
    const getEmbeddingFn = async () => [0.1];

    const results = await semanticSearch(client, {
      query: "q",
      collection: "coll",
      getEmbeddingFn,
    });

    expect(results[0].text).toBeUndefined();
    expect(results[0].metadata).toBeNull();
  });
});

describe("semanticStore", () => {
  test("returns id and success message", async () => {
    const client = mockClient();
    const getEmbeddingFn = async () => [0.1, 0.2, 0.3];

    const result = await semanticStore(client, {
      text: "test text",
      metadata: { key: "value" },
      collection: "coll",
      getEmbeddingFn,
    });

    expect(result.id).toBeDefined();
    expect(typeof result.id).toBe("string");
    expect(result.message).toBe("Text stored successfully");
  });

  test("passes embedding and payload to client.upsert", async () => {
    let upsertedData: any = null;
    const client = mockClient({
      upsert: async (_coll: string, points: any[]) => {
        upsertedData = points;
      },
    });
    const getEmbeddingFn = async () => [0.1, 0.2];

    await semanticStore(client, {
      text: "hello",
      metadata: { tag: "test" },
      collection: "my-coll",
      getEmbeddingFn,
    });

    expect(upsertedData).toHaveLength(1);
    expect(upsertedData[0].vector).toEqual([0.1, 0.2]);
    expect(upsertedData[0].payload.text).toBe("hello");
    expect(upsertedData[0].payload.tag).toBe("test");
    expect(upsertedData[0].payload.created_at).toBeDefined();
  });
});
