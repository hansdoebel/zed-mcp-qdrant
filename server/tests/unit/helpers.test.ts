import { describe, expect, test } from "bun:test";
import {
  fromPayload,
  fromPointId,
  normalizeEmbeddingServerUrl,
  normalizeQdrantUrl,
  toPayload,
  toPointId,
} from "../../index.js";

describe("toPointId", () => {
  test("converts string to UUID point ID", () => {
    const uuid = "550e8400-e29b-41d4-a716-446655440000";
    expect(toPointId(uuid)).toEqual({
      pointIdOptions: { case: "uuid", value: uuid },
    });
  });

  test("converts number to BigInt point ID", () => {
    const result = toPointId(123);
    expect(result).toEqual({
      pointIdOptions: { case: "num", value: BigInt(123) },
    });
  });

  test("handles zero", () => {
    const result = toPointId(0);
    expect(result).toEqual({
      pointIdOptions: { case: "num", value: BigInt(0) },
    });
  });
});

describe("fromPointId", () => {
  test("extracts UUID from point ID with pointIdOptions", () => {
    const uuid = "550e8400-e29b-41d4-a716-446655440000";
    expect(fromPointId({ pointIdOptions: { case: "uuid", value: uuid } })).toBe(
      uuid,
    );
  });

  test("extracts and converts BigInt to string with pointIdOptions", () => {
    expect(fromPointId({ pointIdOptions: { case: "num", value: BigInt(123) } }))
      .toBe("123");
  });

  test("extracts UUID from legacy format", () => {
    const uuid = "550e8400-e29b-41d4-a716-446655440000";
    expect(fromPointId({ uuid })).toBe(uuid);
  });

  test("extracts BigInt from legacy format", () => {
    expect(fromPointId({ num: BigInt(123) })).toBe("123");
  });

  test("returns undefined for null", () => {
    expect(fromPointId(null)).toBeUndefined();
  });

  test("returns undefined for undefined", () => {
    expect(fromPointId(undefined)).toBeUndefined();
  });

  test("returns undefined for empty object", () => {
    expect(fromPointId({})).toBeUndefined();
  });
});

describe("toPayload", () => {
  test("converts string values", () => {
    expect(toPayload({ name: "test" })).toEqual({
      name: { kind: { case: "stringValue", value: "test" } },
    });
  });

  test("converts integer values", () => {
    const result = toPayload({ count: 42 });
    expect(result).toEqual({
      count: { kind: { case: "integerValue", value: BigInt(42) } },
    });
  });

  test("converts float values", () => {
    expect(toPayload({ score: 3.14 })).toEqual({
      score: { kind: { case: "doubleValue", value: 3.14 } },
    });
  });

  test("converts boolean values", () => {
    expect(toPayload({ active: true })).toEqual({
      active: { kind: { case: "boolValue", value: true } },
    });
    expect(toPayload({ active: false })).toEqual({
      active: { kind: { case: "boolValue", value: false } },
    });
  });

  test("JSON-stringifies arrays", () => {
    expect(toPayload({ tags: ["a", "b"] })).toEqual({
      tags: { kind: { case: "stringValue", value: '["a","b"]' } },
    });
  });

  test("JSON-stringifies objects", () => {
    expect(toPayload({ nested: { key: "value" } })).toEqual({
      nested: { kind: { case: "stringValue", value: '{"key":"value"}' } },
    });
  });

  test("handles empty object", () => {
    expect(toPayload({})).toEqual({});
  });

  test("handles multiple fields", () => {
    const result = toPayload({ name: "test", count: 5, active: true });
    expect(result).toEqual({
      name: { kind: { case: "stringValue", value: "test" } },
      count: { kind: { case: "integerValue", value: BigInt(5) } },
      active: { kind: { case: "boolValue", value: true } },
    });
  });
});

describe("fromPayload", () => {
  test("extracts string values", () => {
    expect(fromPayload({ name: { stringValue: "test" } })).toEqual({
      name: "test",
    });
  });

  test("extracts integer values as strings", () => {
    expect(fromPayload({ count: { integerValue: BigInt(42) } })).toEqual({
      count: "42",
    });
  });

  test("extracts double values", () => {
    expect(fromPayload({ score: { doubleValue: 3.14 } })).toEqual({
      score: 3.14,
    });
  });

  test("extracts boolean values", () => {
    expect(fromPayload({ active: { boolValue: true } })).toEqual({
      active: true,
    });
    expect(fromPayload({ active: { boolValue: false } })).toEqual({
      active: false,
    });
  });

  test("returns null for null payload", () => {
    expect(fromPayload(null)).toBeNull();
  });

  test("returns null for undefined payload", () => {
    expect(fromPayload(undefined)).toBeNull();
  });

  test("handles empty payload", () => {
    expect(fromPayload({})).toEqual({});
  });

  test("handles multiple fields", () => {
    expect(
      fromPayload({
        name: { stringValue: "test" },
        count: { integerValue: BigInt(5) },
        active: { boolValue: true },
      }),
    ).toEqual({
      name: "test",
      count: "5",
      active: true,
    });
  });
});

describe("normalizeQdrantUrl", () => {
  test("returns default grpc url for empty input", () => {
    expect(normalizeQdrantUrl("")).toBe("http://localhost:6334");
  });

  test("returns default grpc url for undefined input", () => {
    expect(normalizeQdrantUrl(undefined)).toBe("http://localhost:6334");
  });

  test("returns default grpc url for null input", () => {
    expect(normalizeQdrantUrl(null)).toBe("http://localhost:6334");
  });

  test("returns default rest url when protocol is rest", () => {
    expect(normalizeQdrantUrl("", "rest")).toBe("http://localhost:6333");
  });

  test("returns default rest url for undefined with rest protocol", () => {
    expect(normalizeQdrantUrl(undefined, "rest")).toBe("http://localhost:6333");
  });

  test("adds default grpc port if missing", () => {
    expect(normalizeQdrantUrl("https://example.com")).toBe(
      "https://example.com:6334",
    );
  });

  test("adds default rest port if missing", () => {
    expect(normalizeQdrantUrl("https://example.com", "rest")).toBe(
      "https://example.com:6333",
    );
  });

  test("preserves existing port", () => {
    expect(normalizeQdrantUrl("https://example.com:6333")).toBe(
      "https://example.com:6333",
    );
  });

  test("preserves existing port regardless of protocol", () => {
    expect(normalizeQdrantUrl("https://example.com:6334", "rest")).toBe(
      "https://example.com:6334",
    );
  });

  test("handles localhost without port", () => {
    expect(normalizeQdrantUrl("http://localhost")).toBe(
      "http://localhost:6334",
    );
  });

  test("throws on invalid URL", () => {
    expect(() => normalizeQdrantUrl("not-a-url")).toThrow("Invalid QDRANT_URL");
  });

  test("handles cloud URLs", () => {
    const cloudUrl =
      "https://00000000-0000-0000-0000-000000000000.eu-central-1-0.aws.cloud.qdrant.io";
    expect(normalizeQdrantUrl(cloudUrl)).toBe(`${cloudUrl}:6334`);
    expect(normalizeQdrantUrl(cloudUrl, "rest")).toBe(`${cloudUrl}:6333`);
  });
});

describe("normalizeEmbeddingServerUrl", () => {
  test("returns default for empty input", () => {
    expect(normalizeEmbeddingServerUrl("")).toBe("http://localhost:8080");
  });

  test("returns default for undefined input", () => {
    expect(normalizeEmbeddingServerUrl(undefined)).toBe("http://localhost:8080");
  });

  test("returns default for null input", () => {
    expect(normalizeEmbeddingServerUrl(null)).toBe("http://localhost:8080");
  });

  test("normalizes valid URL with port", () => {
    expect(normalizeEmbeddingServerUrl("http://llama.local:8080/")).toBe(
      "http://llama.local:8080",
    );
  });

  test("normalizes valid URL without trailing slash", () => {
    expect(normalizeEmbeddingServerUrl("http://llama.local:8080")).toBe(
      "http://llama.local:8080",
    );
  });

  test("strips path from URL", () => {
    expect(normalizeEmbeddingServerUrl("http://localhost:8080/v1/embeddings")).toBe(
      "http://localhost:8080",
    );
  });

  test("throws on invalid URL", () => {
    expect(() => normalizeEmbeddingServerUrl("not-a-url")).toThrow("Invalid EMBEDDING_SERVER_URL");
  });
});
