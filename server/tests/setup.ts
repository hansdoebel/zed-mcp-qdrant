import { afterAll } from "bun:test";
import {
  createConfig,
  createQdrantClient,
  deleteCollection,
} from "../index.js";
import * as fs from "fs";
import * as path from "path";

const envPath = path.join(import.meta.dir, "../../.env");
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, "utf-8");
  for (const line of envContent.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex > 0) {
      const key = trimmed.slice(0, eqIndex).trim();
      const value = trimmed.slice(eqIndex + 1).trim();
      process.env[key] = value;
    }
  }
}

export const TEST_COLLECTION_PREFIX = `test_${Date.now()}_`;

const collectionsToDelete: string[] = [];

export function registerTestCollection(name: string): string {
  collectionsToDelete.push(name);
  return name;
}

export function generateTestCollectionName(suffix: string = ""): string {
  const name = `${TEST_COLLECTION_PREFIX}${
    suffix || crypto.randomUUID().slice(0, 8)
  }`;
  return registerTestCollection(name);
}

export function getTestConfig() {
  return createConfig();
}

export function getTestClient() {
  const config = getTestConfig();
  return createQdrantClient(config);
}

afterAll(async () => {
  if (collectionsToDelete.length === 0) return;

  const client = getTestClient();

  for (const collection of collectionsToDelete) {
    try {
      await deleteCollection(client, collection);
    } catch {
      // Ignore - collection may not exist
    }
  }
});
