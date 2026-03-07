import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  generateTestCollectionName,
  getTestClient,
  getTestConfig,
} from "../setup.ts";
import {
  countPoints,
  deleteCollection,
  getEmbedding,
  semanticSearch,
  semanticStore,
} from "../../index.js";

describe("Semantic Operations (requires llama.cpp server)", () => {
  let client: any;
  let config: any;
  let testCollection: string;
  let storedIds: string[] = [];

  beforeAll(async () => {
    config = getTestConfig();
    client = getTestClient();
    testCollection = generateTestCollectionName("semantic");
  });

  afterAll(async () => {
    try {
      await deleteCollection(client, testCollection);
    } catch {
      // Ignore cleanup errors
    }
  });

  const getEmbeddingFn = (text: string) =>
    getEmbedding(text, config.embeddingServerUrl, config.embeddingModel);

  test("getEmbedding returns vector from embedding server", async () => {
    const embedding = await getEmbeddingFn("test text");
    expect(Array.isArray(embedding)).toBe(true);
    expect(embedding.length).toBeGreaterThan(0);
    expect(typeof embedding[0]).toBe("number");
  });

  test("getEmbedding returns consistent vector size", async () => {
    const embedding1 = await getEmbeddingFn("first text");
    const embedding2 = await getEmbeddingFn("second text");
    expect(embedding1.length).toBe(embedding2.length);
  });

  test("semanticStore stores text with auto-generated embedding", async () => {
    const result = await semanticStore(client, {
      text: "The quick brown fox jumps over the lazy dog",
      metadata: { category: "animals" },
      collection: testCollection,
      getEmbeddingFn,
    });
    expect(result.id).toBeDefined();
    expect(result.message).toContain("stored successfully");
    storedIds.push(result.id);
  });

  test("semanticStore stores multiple texts", async () => {
    const result1 = await semanticStore(client, {
      text: "Machine learning is a subset of artificial intelligence",
      metadata: { category: "technology" },
      collection: testCollection,
      getEmbeddingFn,
    });
    storedIds.push(result1.id);

    const result2 = await semanticStore(client, {
      text: "A cat sat on the mat watching birds",
      metadata: { category: "animals" },
      collection: testCollection,
      getEmbeddingFn,
    });
    storedIds.push(result2.id);

    expect(storedIds).toHaveLength(3);
  });

  test("semanticStore with empty metadata", async () => {
    const result = await semanticStore(client, {
      text: "Text without metadata",
      metadata: {},
      collection: testCollection,
      getEmbeddingFn,
    });
    expect(result.id).toBeDefined();
    storedIds.push(result.id);
  });

  test("stored texts are counted correctly", async () => {
    const count = await countPoints(client, testCollection, null, true);
    expect(parseInt(count.count)).toBe(storedIds.length);
  });

  test("semanticSearch finds semantically similar texts", async () => {
    const results = await semanticSearch(client, {
      query: "animals like dogs and cats",
      limit: 5,
      collection: testCollection,
      getEmbeddingFn,
    });

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].score).toBeDefined();
    expect(results[0].id).toBeDefined();
  });

  test("semanticSearch returns results with metadata", async () => {
    const results = await semanticSearch(client, {
      query: "technology and computers",
      limit: 5,
      collection: testCollection,
      getEmbeddingFn,
    });

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].metadata).toBeDefined();
  });

  test("semanticSearch respects limit parameter", async () => {
    const results = await semanticSearch(client, {
      query: "any query",
      limit: 1,
      collection: testCollection,
      getEmbeddingFn,
    });

    expect(results).toHaveLength(1);
  });

  test("semanticSearch returns scores in descending order", async () => {
    const results = await semanticSearch(client, {
      query: "animals",
      limit: 3,
      collection: testCollection,
      getEmbeddingFn,
    });

    for (let i = 0; i < results.length - 1; i++) {
      expect(results[i].score).toBeGreaterThanOrEqual(results[i + 1].score);
    }
  });

  test("store and retrieve with special characters", async () => {
    const specialText =
      "Code example: console.log('Hello, World!'); // prints greeting";
    const result = await semanticStore(client, {
      text: specialText,
      metadata: { type: "code" },
      collection: testCollection,
      getEmbeddingFn,
    });
    expect(result.id).toBeDefined();
    storedIds.push(result.id);

    const searchResults = await semanticSearch(client, {
      query: "code example print hello",
      limit: 1,
      collection: testCollection,
      getEmbeddingFn,
    });
    expect(searchResults.length).toBeGreaterThan(0);
  });

  test("store and retrieve with unicode", async () => {
    const unicodeText = "Internationalization: Bonjour, Guten Tag, Konnichiwa";
    const result = await semanticStore(client, {
      text: unicodeText,
      metadata: { type: "greeting" },
      collection: testCollection,
      getEmbeddingFn,
    });
    expect(result.id).toBeDefined();
    storedIds.push(result.id);

    const searchResults = await semanticSearch(client, {
      query: "international greetings in different languages",
      limit: 1,
      collection: testCollection,
      getEmbeddingFn,
    });
    expect(searchResults.length).toBeGreaterThan(0);
  });
});

describe("Semantic Operations: Edge Cases", () => {
  let client: any;
  let config: any;
  let testCollection: string;

  beforeAll(() => {
    config = getTestConfig();
    client = getTestClient();
    testCollection = generateTestCollectionName("semantic-edge");
  });

  afterAll(async () => {
    try {
      await deleteCollection(client, testCollection);
    } catch {
      // Ignore cleanup errors
    }
  });

  const getEmbeddingFn = (text: string) =>
    getEmbedding(text, config.embeddingServerUrl, config.embeddingModel);

  test("search on empty collection returns empty results", async () => {
    const results = await semanticSearch(client, {
      query: "any query",
      limit: 5,
      collection: testCollection,
      getEmbeddingFn,
    });
    expect(results).toHaveLength(0);
  });

  test("store after search on empty collection works", async () => {
    const result = await semanticStore(client, {
      text: "First document after empty search",
      collection: testCollection,
      getEmbeddingFn,
    });
    expect(result.id).toBeDefined();

    const searchResults = await semanticSearch(client, {
      query: "first document",
      limit: 1,
      collection: testCollection,
      getEmbeddingFn,
    });
    expect(searchResults).toHaveLength(1);
  });
});
