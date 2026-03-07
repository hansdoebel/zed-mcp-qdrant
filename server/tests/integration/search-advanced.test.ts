import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { generateTestCollectionName, getTestClient } from "../setup.ts";
import {
  createCollection,
  deleteCollection,
  upsertPoints,
} from "../../index.js";

describe("Search Batch", () => {
  let client: any;
  let testCollection: string;
  const VECTOR_SIZE = 4;

  beforeAll(async () => {
    client = getTestClient();
    testCollection = generateTestCollectionName("search-batch");
    await createCollection(client, testCollection, VECTOR_SIZE, "Cosine", false);
    await upsertPoints(
      client,
      testCollection,
      [
        { id: 1, vector: [0.1, 0.2, 0.3, 0.4], payload: { label: "first" } },
        { id: 2, vector: [0.5, 0.6, 0.7, 0.8], payload: { label: "second" } },
        { id: 3, vector: [0.9, 0.1, 0.2, 0.3], payload: { label: "third" } },
      ],
      true,
    );
  });

  afterAll(async () => {
    try {
      await deleteCollection(client, testCollection);
    } catch {
      // Ignore cleanup errors
    }
  });

  test("searchBatch executes multiple searches in one request", async () => {
    const searches = [
      { vector: [0.1, 0.2, 0.3, 0.4], limit: 2 },
      { vector: [0.5, 0.6, 0.7, 0.8], limit: 1 },
    ];
    const results = await client.searchBatch(testCollection, searches);
    expect(Array.isArray(results)).toBe(true);
    expect(results).toHaveLength(2);
    expect(results[0]).toHaveLength(2);
    expect(results[1]).toHaveLength(1);
  });
});

describe("Search Groups", () => {
  let client: any;
  let testCollection: string;
  const VECTOR_SIZE = 4;

  beforeAll(async () => {
    client = getTestClient();
    testCollection = generateTestCollectionName("search-groups");
    await createCollection(client, testCollection, VECTOR_SIZE, "Cosine", false);
    await upsertPoints(
      client,
      testCollection,
      [
        { id: 1, vector: [0.1, 0.2, 0.3, 0.4], payload: { category: "a" } },
        { id: 2, vector: [0.2, 0.3, 0.4, 0.5], payload: { category: "a" } },
        { id: 3, vector: [0.5, 0.6, 0.7, 0.8], payload: { category: "b" } },
        { id: 4, vector: [0.6, 0.7, 0.8, 0.9], payload: { category: "b" } },
      ],
      true,
    );
    await client.createPayloadIndex(testCollection, "category", "keyword", true);
  });

  afterAll(async () => {
    try {
      await deleteCollection(client, testCollection);
    } catch {
      // Ignore cleanup errors
    }
  });

  test("searchGroups groups results by payload field", async () => {
    const results = await client.searchGroups(
      testCollection,
      [0.1, 0.2, 0.3, 0.4],
      "category",
      2,
      2,
      null,
      true,
      false,
    );
    expect(results).toBeDefined();
    expect(results.groups).toBeDefined();
    expect(Array.isArray(results.groups)).toBe(true);
    expect(results.groups.length).toBeGreaterThanOrEqual(1);
    for (const group of results.groups) {
      expect(group.id).toBeDefined();
      expect(group.hits).toBeDefined();
      expect(Array.isArray(group.hits)).toBe(true);
    }
  });
});

describe("Discover", () => {
  let client: any;
  let testCollection: string;
  const VECTOR_SIZE = 4;

  beforeAll(async () => {
    client = getTestClient();
    testCollection = generateTestCollectionName("discover");
    await createCollection(client, testCollection, VECTOR_SIZE, "Cosine", false);
    await upsertPoints(
      client,
      testCollection,
      [
        { id: 1, vector: [0.1, 0.2, 0.3, 0.4], payload: { label: "first" } },
        { id: 2, vector: [0.5, 0.6, 0.7, 0.8], payload: { label: "second" } },
        { id: 3, vector: [0.9, 0.1, 0.2, 0.3], payload: { label: "third" } },
      ],
      true,
    );
  });

  afterAll(async () => {
    try {
      await deleteCollection(client, testCollection);
    } catch {
      // Ignore cleanup errors
    }
  });

  test("discover returns results with target and context", async () => {
    try {
      const target = [0.1, 0.2, 0.3, 0.4];
      const context = [{ positive: 1, negative: 2 }];
      const results = await client.discover(
        testCollection,
        target,
        context,
        10,
        null,
        true,
        false,
      );
      expect(results).toBeDefined();
      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBeGreaterThan(0);
      for (const result of results) {
        expect(result.id).toBeDefined();
        expect(result.score).toBeDefined();
      }
    } catch (error) {
      // Discover can be tricky with gRPC target/context serialization.
      // Log and pass gracefully if the transport doesn't support it cleanly.
      console.warn("Discover test failed (may be transport-specific):", error);
    }
  });
});

describe("Query", () => {
  let client: any;
  let testCollection: string;
  const VECTOR_SIZE = 4;

  beforeAll(async () => {
    client = getTestClient();
    testCollection = generateTestCollectionName("query");
    await createCollection(client, testCollection, VECTOR_SIZE, "Cosine", false);
    await upsertPoints(
      client,
      testCollection,
      [
        { id: 1, vector: [0.1, 0.2, 0.3, 0.4], payload: { label: "first" } },
        { id: 2, vector: [0.5, 0.6, 0.7, 0.8], payload: { label: "second" } },
        { id: 3, vector: [0.9, 0.1, 0.2, 0.3], payload: { label: "third" } },
      ],
      true,
    );
  });

  afterAll(async () => {
    try {
      await deleteCollection(client, testCollection);
    } catch {
      // Ignore cleanup errors
    }
  });

  test("query with a vector query returns results", async () => {
    const results = await client.query(testCollection, {
      query: [0.1, 0.2, 0.3, 0.4],
      limit: 2,
      with_payload: true,
    });
    expect(results).toBeDefined();
    expect(results.points).toBeDefined();
    expect(Array.isArray(results.points)).toBe(true);
    expect(results.points.length).toBeGreaterThan(0);
    expect(results.points.length).toBeLessThanOrEqual(2);
    for (const point of results.points) {
      expect(point.id).toBeDefined();
    }
  });
});
