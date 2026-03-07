import { describe, expect, test } from "bun:test";
import {
  createConfig,
  parseToolGroups,
  ALL_TOOL_GROUPS,
  DEFAULT_TOOL_GROUPS,
} from "../../index.js";

describe("createConfig", () => {
  test("returns defaults when no env vars set", () => {
    const config = createConfig({});
    expect(config.qdrantUrl).toBe("http://localhost:6334");
    expect(config.qdrantApiKey).toBeUndefined();
    expect(config.collectionName).toBeUndefined();
    expect(config.embeddingServerUrl).toBe("http://localhost:8080");
    expect(config.embeddingApiKey).toBeUndefined();
    expect(config.embeddingModel).toBeUndefined();
    expect(config.transportProtocol).toBe("grpc");
  });

  test("uses rest defaults when TRANSPORT_PROTOCOL is rest", () => {
    const config = createConfig({ TRANSPORT_PROTOCOL: "rest" });
    expect(config.qdrantUrl).toBe("http://localhost:6333");
    expect(config.transportProtocol).toBe("rest");
  });

  test("normalizes TRANSPORT_PROTOCOL to lowercase", () => {
    const config = createConfig({ TRANSPORT_PROTOCOL: "REST" });
    expect(config.transportProtocol).toBe("rest");
    expect(config.qdrantUrl).toBe("http://localhost:6333");
  });

  test("passes through all env vars", () => {
    const config = createConfig({
      QDRANT_URL: "https://my-qdrant.example.com:6334",
      QDRANT_API_KEY: "my-api-key",
      COLLECTION_NAME: "my-collection",
      EMBEDDING_SERVER_URL: "http://embed.local:9090",
      EMBEDDING_API_KEY: "embed-key",
      EMBEDDING_MODEL: "all-MiniLM-L6-v2",
      TRANSPORT_PROTOCOL: "grpc",
    });
    expect(config.qdrantUrl).toBe("https://my-qdrant.example.com:6334");
    expect(config.qdrantApiKey).toBe("my-api-key");
    expect(config.collectionName).toBe("my-collection");
    expect(config.embeddingServerUrl).toBe("http://embed.local:9090");
    expect(config.embeddingApiKey).toBe("embed-key");
    expect(config.embeddingModel).toBe("all-MiniLM-L6-v2");
    expect(config.transportProtocol).toBe("grpc");
  });

  test("normalizes QDRANT_URL with missing port", () => {
    const config = createConfig({ QDRANT_URL: "https://qdrant.example.com" });
    expect(config.qdrantUrl).toBe("https://qdrant.example.com:6334");
  });

  test("normalizes EMBEDDING_SERVER_URL with trailing slash", () => {
    const config = createConfig({
      EMBEDDING_SERVER_URL: "http://localhost:8080/",
    });
    expect(config.embeddingServerUrl).toBe("http://localhost:8080");
  });

  test("returns default tool groups when ENABLED_TOOL_GROUPS not set", () => {
    const config = createConfig({});
    expect(config.enabledToolGroups).toEqual(DEFAULT_TOOL_GROUPS);
  });

  test("parses ENABLED_TOOL_GROUPS from env", () => {
    const config = createConfig({
      ENABLED_TOOL_GROUPS: "core,collections,search",
    });
    expect(config.enabledToolGroups).toEqual([
      "core",
      "collections",
      "search",
    ]);
  });

  test("enables all groups with 'all'", () => {
    const config = createConfig({ ENABLED_TOOL_GROUPS: "all" });
    expect(config.enabledToolGroups).toEqual(ALL_TOOL_GROUPS);
  });
});

describe("parseToolGroups", () => {
  test("returns default groups when env is empty", () => {
    expect(parseToolGroups({})).toEqual(["core"]);
  });

  test("returns default groups when value is empty string", () => {
    expect(parseToolGroups({ ENABLED_TOOL_GROUPS: "" })).toEqual(["core"]);
  });

  test("returns default groups when value is whitespace", () => {
    expect(parseToolGroups({ ENABLED_TOOL_GROUPS: "  " })).toEqual(["core"]);
  });

  test("parses single group", () => {
    expect(parseToolGroups({ ENABLED_TOOL_GROUPS: "points" })).toEqual([
      "points",
    ]);
  });

  test("parses multiple groups", () => {
    expect(
      parseToolGroups({ ENABLED_TOOL_GROUPS: "core,points,search" }),
    ).toEqual(["core", "points", "search"]);
  });

  test("trims whitespace around groups", () => {
    expect(
      parseToolGroups({ ENABLED_TOOL_GROUPS: " core , points , search " }),
    ).toEqual(["core", "points", "search"]);
  });

  test("normalizes to lowercase", () => {
    expect(
      parseToolGroups({ ENABLED_TOOL_GROUPS: "Core,POINTS,Search" }),
    ).toEqual(["core", "points", "search"]);
  });

  test("'all' returns all groups", () => {
    expect(parseToolGroups({ ENABLED_TOOL_GROUPS: "all" })).toEqual(
      ALL_TOOL_GROUPS,
    );
  });

  test("throws on invalid group name", () => {
    expect(() =>
      parseToolGroups({ ENABLED_TOOL_GROUPS: "core,invalid" }),
    ).toThrow("Invalid tool groups: invalid");
  });

  test("throws listing all invalid groups", () => {
    expect(() =>
      parseToolGroups({ ENABLED_TOOL_GROUPS: "foo,bar" }),
    ).toThrow("Invalid tool groups: foo, bar");
  });
});
