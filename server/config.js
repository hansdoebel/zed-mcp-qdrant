export function normalizeQdrantUrl(url, protocol = "grpc") {
  const defaultPort = protocol === "rest" ? 6333 : 6334;
  if (!url) return `http://localhost:${defaultPort}`;
  try {
    const parsed = new URL(url);
    if (!parsed.port) {
      return `${parsed.protocol}//${parsed.hostname}:${defaultPort}`;
    }
    return parsed.origin;
  } catch {
    throw new Error(`Invalid QDRANT_URL: ${url}`);
  }
}

export function normalizeEmbeddingServerUrl(url) {
  if (!url) return "http://localhost:8080";
  try {
    const parsed = new URL(url);
    return parsed.origin;
  } catch {
    throw new Error(`Invalid EMBEDDING_SERVER_URL: ${url}`);
  }
}

export function createConfig(env = process.env) {
  const transportProtocol = (env.TRANSPORT_PROTOCOL || "grpc").toLowerCase();
  return {
    qdrantUrl: normalizeQdrantUrl(env.QDRANT_URL, transportProtocol),
    qdrantApiKey: env.QDRANT_API_KEY,
    collectionName: env.COLLECTION_NAME,
    embeddingServerUrl: normalizeEmbeddingServerUrl(env.EMBEDDING_SERVER_URL),
    embeddingApiKey: env.EMBEDDING_API_KEY,
    embeddingModel: env.EMBEDDING_MODEL,
    transportProtocol,
  };
}
