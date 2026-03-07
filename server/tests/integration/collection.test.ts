import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { generateTestCollectionName, getTestClient } from "../setup.ts";
import {
  createCollection,
  deleteCollection,
} from "../../index.js";

describe("Collection Operations", () => {
  let client: any;
  let testCollection: string;

  beforeAll(() => {
    client = getTestClient();
    testCollection = generateTestCollectionName("coll");
  });

  test("createCollection creates a new collection", async () => {
    const result = await createCollection(
      client,
      testCollection,
      128,
      "Cosine",
      false,
    );
    expect(result.message).toContain("created successfully");
  });

  test("listCollections includes the created collection", async () => {
    const collections = await client.listCollections();
    const names = collections.map((c: any) => c.name);
    expect(names).toContain(testCollection);
  });

  test("getCollectionInfo returns collection details", async () => {
    const info = await client.getCollectionInfo(testCollection);
    expect(info).toBeDefined();
    expect(info.config).toBeDefined();
  });

  test("deleteCollection removes the collection", async () => {
    const result = await deleteCollection(client, testCollection);
    expect(result.message).toContain("deleted successfully");

    const collections = await client.listCollections();
    const names = collections.map((c: any) => c.name);
    expect(names).not.toContain(testCollection);
  });

  test("getCollectionInfo throws for non-existent collection", async () => {
    const nonExistentName = `nonexistent_${Date.now()}`;
    await expect(client.getCollectionInfo(nonExistentName)).rejects.toThrow();
  });

  test("createCollection with different distance metrics", async () => {
    const euclidCollection = generateTestCollectionName("euclid");
    const dotCollection = generateTestCollectionName("dot");

    const euclidResult = await createCollection(
      client,
      euclidCollection,
      64,
      "Euclid",
      false,
    );
    expect(euclidResult.message).toContain("created successfully");

    const dotResult = await createCollection(
      client,
      dotCollection,
      64,
      "Dot",
      false,
    );
    expect(dotResult.message).toContain("created successfully");

    await deleteCollection(client, euclidCollection);
    await deleteCollection(client, dotCollection);
  });
});
