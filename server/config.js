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

export const ALL_TOOL_GROUPS = [
  "core",
  "collections",
  "points",
  "search",
  "payload",
  "admin",
];

export const DEFAULT_TOOL_GROUPS = ["core"];

export function parseToolGroups(env = process.env) {
  const raw = env.ENABLED_TOOL_GROUPS;
  if (!raw || raw.trim() === "") return DEFAULT_TOOL_GROUPS;
  const groups = raw
    .split(",")
    .map((g) => g.trim().toLowerCase())
    .filter((g) => g.length > 0);
  if (groups.includes("all")) return ALL_TOOL_GROUPS;
  const invalid = groups.filter((g) => !ALL_TOOL_GROUPS.includes(g));
  if (invalid.length > 0) {
    throw new Error(
      `Invalid tool groups: ${invalid.join(", ")}. Valid groups: ${ALL_TOOL_GROUPS.join(", ")}, all`,
    );
  }
  return groups;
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
    enabledToolGroups: parseToolGroups(env),
  };
}
