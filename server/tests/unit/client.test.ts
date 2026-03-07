import { describe, expect, test } from "bun:test";
import { createQdrantClient } from "../../index.js";

describe("createQdrantClient", () => {
  test("returns grpc wrapper by default", () => {
    const client = createQdrantClient({
      qdrantUrl: "http://localhost:6334",
      transportProtocol: "grpc",
    });
    expect(client.protocol).toBe("grpc");
  });

  test("returns rest wrapper when protocol is rest", () => {
    const client = createQdrantClient({
      qdrantUrl: "http://localhost:6333",
      transportProtocol: "rest",
    });
    expect(client.protocol).toBe("rest");
  });
});
