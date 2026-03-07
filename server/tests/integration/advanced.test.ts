import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { generateTestCollectionName, getTestClient } from "../setup.ts";
import {
  createCollection,
  deleteCollection,
  upsertPoints,
} from "../../index.js";

describe("Payload Operations", () => {
  let client: any;
  let testCollection: string;
  const VECTOR_SIZE = 4;
  const POINT_ID_1 = 1;
  const POINT_ID_2 = 2;

  beforeAll(async () => {
    client = getTestClient();
    testCollection = generateTestCollectionName("payload");
    await createCollection(
      client,
      testCollection,
      VECTOR_SIZE,
      "Cosine",
      false,
    );
    await upsertPoints(
      client,
      testCollection,
      [
        {
          id: POINT_ID_1,
          vector: [0.1, 0.2, 0.3, 0.4],
          payload: { label: "first", category: "a" },
        },
        {
          id: POINT_ID_2,
          vector: [0.5, 0.6, 0.7, 0.8],
          payload: { label: "second", category: "b" },
        },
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

  test("setPayload sets new payload fields on a point", async () => {
    await client.setPayload(
      testCollection,
      { color: "red", priority: 1 },
      [POINT_ID_1],
      true,
    );

    const points = await client.getPoints(
      testCollection,
      [POINT_ID_1],
      true,
      false,
    );
    expect(points).toHaveLength(1);
    expect(points[0].payload.color).toBe("red");
    expect(Number(points[0].payload.priority)).toBe(1);
    // Original fields should still be present
    expect(points[0].payload.label).toBe("first");
  });

  test("deletePayload deletes specific payload keys from a point", async () => {
    await client.deletePayload(
      testCollection,
      ["category"],
      [POINT_ID_1],
      true,
    );

    const points = await client.getPoints(
      testCollection,
      [POINT_ID_1],
      true,
      false,
    );
    expect(points).toHaveLength(1);
    expect(points[0].payload.category).toBeUndefined();
    // Other fields should remain
    expect(points[0].payload.label).toBe("first");
  });

  test("createPayloadIndex creates a keyword index on a field", async () => {
    await client.createPayloadIndex(testCollection, "label", "keyword", true);
    // If no error thrown, the index was created successfully
    const info = await client.getCollectionInfo(testCollection);
    expect(info).toBeDefined();
  });

  test("deletePayloadIndex deletes the index", async () => {
    await client.deletePayloadIndex(testCollection, "label", true);
    // If no error thrown, the index was deleted successfully
  });
});

describe("Collection Exists", () => {
  let client: any;
  let testCollection: string;

  beforeAll(async () => {
    client = getTestClient();
    testCollection = generateTestCollectionName("exists");
    await createCollection(
      client,
      testCollection,
      4,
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

  test("collectionExists returns true for existing collection", async () => {
    const exists = await client.collectionExists(testCollection);
    expect(exists).toBe(true);
  });

  test("collectionExists returns false for non-existent collection", async () => {
    const exists = await client.collectionExists(`nonexistent_${Date.now()}`);
    expect(exists).toBe(false);
  });
});

describe("Recommend", () => {
  let client: any;
  let testCollection: string;
  const VECTOR_SIZE = 4;

  beforeAll(async () => {
    client = getTestClient();
    testCollection = generateTestCollectionName("recommend");
    await createCollection(
      client,
      testCollection,
      VECTOR_SIZE,
      "Cosine",
      false,
    );
    await upsertPoints(
      client,
      testCollection,
      [
        {
          id: 1,
          vector: [0.9, 0.1, 0.1, 0.1],
          payload: { label: "alpha" },
        },
        {
          id: 2,
          vector: [0.8, 0.2, 0.1, 0.1],
          payload: { label: "beta" },
        },
        {
          id: 3,
          vector: [0.1, 0.1, 0.9, 0.9],
          payload: { label: "gamma" },
        },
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

  test("recommend with positive IDs returns similar points", async () => {
    const results = await client.recommend(
      testCollection,
      [1],
      [],
      10,
      null,
      true,
      false,
      null,
      null,
    );
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].id).toBeDefined();
    expect(results[0].score).toBeDefined();
  });

  test("recommend respects limit", async () => {
    const results = await client.recommend(
      testCollection,
      [1],
      [],
      1,
      null,
      true,
      false,
      null,
      null,
    );
    expect(results).toHaveLength(1);
  });
});

describe("Update Collection", () => {
  let client: any;
  let testCollection: string;

  beforeAll(async () => {
    client = getTestClient();
    testCollection = generateTestCollectionName("update");
    await createCollection(
      client,
      testCollection,
      4,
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

  test("updateCollection with optimizer config doesn't throw", async () => {
    await client.updateCollection(testCollection, {
      optimizers_config: {
        indexing_threshold: 10000,
      },
    });
    // If no error thrown, the update was successful
  });
});

describe("Aliases", () => {
  let client: any;
  let testCollection: string;
  let aliasName: string;

  beforeAll(async () => {
    client = getTestClient();
    testCollection = generateTestCollectionName("aliases");
    aliasName = `alias_${Date.now()}`;
    await createCollection(
      client,
      testCollection,
      4,
      "Cosine",
      false,
    );
  });

  afterAll(async () => {
    try {
      await client.updateAliases([
        { delete_alias: { alias_name: aliasName } },
      ]);
    } catch {
      // Ignore - alias may already be deleted
    }
    try {
      await deleteCollection(client, testCollection);
    } catch {
      // Ignore cleanup errors
    }
  });

  test("listAliases returns empty initially", async () => {
    const aliases = await client.listAliases();
    const ours = aliases.filter(
      (a: any) => a.collection_name === testCollection,
    );
    expect(ours).toHaveLength(0);
  });

  test("updateAliases creates an alias", async () => {
    await client.updateAliases([
      {
        create_alias: {
          collection_name: testCollection,
          alias_name: aliasName,
        },
      },
    ]);
  });

  test("listCollectionAliases returns the created alias", async () => {
    const aliases = await client.listCollectionAliases(testCollection);
    const names = aliases.map((a: any) => a.alias_name);
    expect(names).toContain(aliasName);
  });

  test("listAliases now includes the alias", async () => {
    const aliases = await client.listAliases();
    const names = aliases.map((a: any) => a.alias_name);
    expect(names).toContain(aliasName);
  });

  test("updateAliases deletes the alias", async () => {
    await client.updateAliases([
      { delete_alias: { alias_name: aliasName } },
    ]);

    const aliases = await client.listCollectionAliases(testCollection);
    const names = aliases.map((a: any) => a.alias_name);
    expect(names).not.toContain(aliasName);
  });
});

describe("Snapshots", () => {
  let client: any;
  let testCollection: string;

  beforeAll(async () => {
    client = getTestClient();
    testCollection = generateTestCollectionName("snapshots");
    await createCollection(
      client,
      testCollection,
      4,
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

  test("listSnapshots returns empty array initially", async () => {
    const snapshots = await client.listSnapshots(testCollection);
    expect(Array.isArray(snapshots)).toBe(true);
    expect(snapshots).toHaveLength(0);
  });

  test("createSnapshot creates a snapshot", async () => {
    const result = await client.createSnapshot(testCollection, true);
    expect(result).toBeDefined();
  });

  test("listSnapshots returns the created snapshot", async () => {
    const snapshots = await client.listSnapshots(testCollection);
    expect(Array.isArray(snapshots)).toBe(true);
    expect(snapshots.length).toBeGreaterThanOrEqual(1);
  });
});
