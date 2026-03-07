import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { generateTestCollectionName, getTestClient } from "../setup.ts";
import {
  countPoints,
  createCollection,
  deleteCollection,
  deletePoints,
  upsertPoints,
} from "../../index.js";

describe("Point Operations", () => {
  let client: any;
  let testCollection: string;
  const VECTOR_SIZE = 4;
  const POINT_ID_1 = 1;
  const POINT_ID_2 = 2;

  beforeAll(async () => {
    client = getTestClient();
    testCollection = generateTestCollectionName("points");
    await createCollection(
      client,
      testCollection,
      VECTOR_SIZE,
      "Cosine",
      false,
    );
  });

  afterAll(async () => {
    try {
      await deleteCollection(client, testCollection);
    } catch {
      // Ignore cleanup errors
    }
  });

  test("upsertPoints inserts points", async () => {
    const points = [
      {
        id: POINT_ID_1,
        vector: [0.1, 0.2, 0.3, 0.4],
        payload: { label: "first" },
      },
      {
        id: POINT_ID_2,
        vector: [0.5, 0.6, 0.7, 0.8],
        payload: { label: "second" },
      },
    ];
    const result = await upsertPoints(client, testCollection, points, true);
    expect(result.message).toContain("upserted successfully");
  });

  test("countPoints returns correct count", async () => {
    const result = await countPoints(client, testCollection, null, true);
    expect(parseInt(result.count)).toBe(2);
  });

  test("getPoints retrieves points by ID with payload", async () => {
    const points = await client.getPoints(
      testCollection,
      [POINT_ID_1],
      true,
      false,
    );
    expect(points).toHaveLength(1);
    expect(points[0].id).toBe("1");
    expect(points[0].payload).toBeDefined();
  });

  test("getPoints retrieves points by ID with vector", async () => {
    const points = await client.getPoints(
      testCollection,
      [POINT_ID_1],
      true,
      true,
    );
    expect(points).toHaveLength(1);
    expect(points[0].vector).toHaveLength(VECTOR_SIZE);
  });

  test("getPoints retrieves multiple points", async () => {
    const points = await client.getPoints(
      testCollection,
      [POINT_ID_1, POINT_ID_2],
      true,
      false,
    );
    expect(points).toHaveLength(2);
  });

  test("scrollPoints paginates through points", async () => {
    const result = await client.scrollPoints(
      testCollection,
      1,
      null,
      null,
      true,
      false,
    );
    expect(result.points).toHaveLength(1);
  });

  test("searchPoints finds similar vectors", async () => {
    const queryVector = [0.1, 0.2, 0.3, 0.4];
    const results = await client.search(
      testCollection,
      queryVector,
      2,
      null,
      true,
      false,
      null,
    );
    expect(results).toHaveLength(2);
    expect(results[0].id).toBe("1");
    expect(results[0].score).toBeGreaterThan(results[1].score);
  });

  test("searchPoints respects limit", async () => {
    const queryVector = [0.1, 0.2, 0.3, 0.4];
    const results = await client.search(
      testCollection,
      queryVector,
      1,
      null,
      true,
      false,
      null,
    );
    expect(results).toHaveLength(1);
  });

  test("upsertPoints updates existing point", async () => {
    const points = [
      {
        id: POINT_ID_1,
        vector: [0.9, 0.8, 0.7, 0.6],
        payload: { label: "updated" },
      },
    ];
    await upsertPoints(client, testCollection, points, true);

    const retrieved = await client.getPoints(
      testCollection,
      [POINT_ID_1],
      true,
      false,
    );
    expect(retrieved[0].payload).toBeDefined();
  });

  test("deletePoints removes specific points", async () => {
    await deletePoints(client, testCollection, [POINT_ID_2], null);
    const count = await countPoints(client, testCollection, null, true);
    expect(parseInt(count.count)).toBe(1);
  });

  test("deletePoints throws when neither ids nor filter provided", async () => {
    await expect(deletePoints(client, testCollection, null, null)).rejects
      .toThrow(
        "Either ids or filter must be provided",
      );
  });

  test("upsertPoints with numeric IDs", async () => {
    const points = [
      { id: 100, vector: [0.1, 0.2, 0.3, 0.4], payload: { label: "numeric" } },
    ];
    const result = await upsertPoints(client, testCollection, points, true);
    expect(result.message).toContain("upserted successfully");

    const retrieved = await client.getPoints(
      testCollection,
      [100],
      true,
      false,
    );
    expect(retrieved).toHaveLength(1);
    expect(retrieved[0].id).toBe("100");
  });
});

describe("Point Operations: Filter-based delete", () => {
  let client: any;
  let testCollection: string;
  const VECTOR_SIZE = 4;

  beforeAll(async () => {
    client = getTestClient();
    testCollection = generateTestCollectionName("points-filter");
    await createCollection(client, testCollection, VECTOR_SIZE, "Cosine", false);

    await upsertPoints(client, testCollection, [
      { id: 1, vector: [0.1, 0.2, 0.3, 0.4], payload: { category: "a" } },
      { id: 2, vector: [0.5, 0.6, 0.7, 0.8], payload: { category: "b" } },
      { id: 3, vector: [0.2, 0.3, 0.4, 0.5], payload: { category: "a" } },
    ], true);
  });

  afterAll(async () => {
    try {
      await deleteCollection(client, testCollection);
    } catch {
      // Ignore cleanup errors
    }
  });

  test("deletePoints with filter removes matching points", async () => {
    const filter = {
      must: [{ key: "category", match: { value: "a" } }],
    };
    await deletePoints(client, testCollection, null, filter);
    const count = await countPoints(client, testCollection, null, true);
    expect(parseInt(count.count)).toBe(1);
  });
});
