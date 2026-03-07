export {
  normalizeQdrantUrl,
  normalizeEmbeddingServerUrl,
  createConfig,
  parseToolGroups,
  ALL_TOOL_GROUPS,
  DEFAULT_TOOL_GROUPS,
} from "./config.js";
export {
  toPointId,
  fromPointId,
  toPayload,
  fromPayload,
} from "./grpc-client.js";
export { createQdrantClient } from "./client.js";
export { getEmbedding } from "./embedding.js";
export {
  createCollection,
  deleteCollection,
  ensureCollection,
  semanticStore,
  semanticSearch,
  upsertPoints,
  deletePoints,
  countPoints,
} from "./operations.js";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod/v3";
import { createConfig } from "./config.js";
import { createQdrantClient } from "./client.js";
import { getEmbedding } from "./embedding.js";
import {
  createCollection,
  deleteCollection,
  semanticStore,
  semanticSearch,
  upsertPoints,
  deletePoints,
  countPoints,
} from "./operations.js";

import { fileURLToPath } from "url";
import { resolve } from "path";
const isMainModule = (() => {
  try {
    return (
      typeof process !== "undefined" &&
      process.argv[1] &&
      resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])
    );
  } catch {
    return false;
  }
})();

if (isMainModule) {
  const config = createConfig();
  const COLLECTION_NAME = config.collectionName;
  const EMBEDDING_SERVER_URL = config.embeddingServerUrl;
  const EMBEDDING_API_KEY = config.embeddingApiKey;
  const EMBEDDING_MODEL = config.embeddingModel;

  let qdrantClient;

  function getClient() {
    if (!qdrantClient) qdrantClient = createQdrantClient(config);
    return qdrantClient;
  }

  function getEmbeddingWithConfig(text) {
    return getEmbedding(
      text,
      EMBEDDING_SERVER_URL,
      EMBEDDING_MODEL,
      EMBEDDING_API_KEY,
    );
  }

  const server = new McpServer(
    { name: "qdrant-mcp-server", version: "0.1.1" },
    { capabilities: { tools: {} } },
  );

  function toolResult(result) {
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  }

  function toolError(error) {
    return {
      isError: true,
      content: [
        { type: "text", text: `Error: ${error.message || String(error)}` },
      ],
    };
  }

  function safeTool(fn) {
    return async (args) => {
      try {
        return await fn(args);
      } catch (error) {
        return toolError(error);
      }
    };
  }

  const enabledGroups = new Set(config.enabledToolGroups);

  function isGroupEnabled(group) {
    return enabledGroups.has(group);
  }

  server.registerTool(
    "qdrant-store",
    {
      description:
        "Store text with semantic embedding in Qdrant. Automatically generates embeddings via the configured embedding server.",
      inputSchema: {
        text: z.string().describe("The text content to store"),
        metadata: z
          .object({
            source: z.string().describe("Source file path or URL"),
            type: z.enum(["code", "doc", "note", "config"]).optional().describe("Content type"),
            language: z.string().optional().describe("Programming language (e.g. js, py, rust)"),
            tags: z.array(z.string()).optional().describe("Tags for filtering"),
          })
          .passthrough()
          .optional()
          .describe("Metadata with required source field"),
        collection: z
          .string()
          .optional()
          .describe(`Collection name (default: ${COLLECTION_NAME})`),
      },
    },
    safeTool(async ({ text, metadata, collection }) => {
      const client = getClient();
      const result = await semanticStore(client, {
        text,
        metadata: metadata || {},
        collection: collection || COLLECTION_NAME,
        getEmbeddingFn: getEmbeddingWithConfig,
      });
      return toolResult(result);
    }),
  );

  server.registerTool(
    "qdrant-find",
    {
      description:
        "Find semantically similar texts. Automatically generates embeddings via the configured embedding server.",
      inputSchema: {
        query: z.string().describe("Search query"),
        limit: z.number().optional().describe("Max results (default: 5)"),
        collection: z
          .string()
          .optional()
          .describe(`Collection name (default: ${COLLECTION_NAME})`),
        filter: z.record(z.unknown()).optional().describe("Filter conditions"),
      },
    },
    safeTool(async ({ query, limit, collection, filter }) => {
      const client = getClient();
      const result = await semanticSearch(client, {
        query,
        limit: limit || 5,
        collection: collection || COLLECTION_NAME,
        filter,
        getEmbeddingFn: getEmbeddingWithConfig,
      });
      return toolResult(result);
    }),
  );

  server.registerTool(
    "qdrant-list-collections",
    { description: "List all collections" },
    safeTool(async () => {
      const client = getClient();
      return toolResult(await client.listCollections());
    }),
  );

  if (isGroupEnabled("collections")) {

  server.registerTool(
    "qdrant-create-collection",
    {
      description: "Create a new vector collection",
      inputSchema: {
        name: z.string().describe("Collection name"),
        vector_size: z.number().describe("Vector dimension"),
        distance: z
          .enum(["Cosine", "Euclid", "Dot"])
          .optional()
          .describe("Distance metric"),
        on_disk: z.boolean().optional().describe("Store on disk"),
      },
    },
    safeTool(async ({ name, vector_size, distance, on_disk }) => {
      const client = getClient();
      const result = await createCollection(
        client,
        name,
        vector_size,
        distance,
        on_disk,
      );
      return toolResult(result);
    }),
  );

  server.registerTool(
    "qdrant-delete-collection",
    {
      description: "Delete a collection",
      inputSchema: { name: z.string().describe("Collection name") },
    },
    safeTool(async ({ name }) => {
      const client = getClient();
      const result = await deleteCollection(client, name);
      return toolResult(result);
    }),
  );

  server.registerTool(
    "qdrant-get-collection-info",
    {
      description: "Get collection details",
      inputSchema: { name: z.string().describe("Collection name") },
    },
    safeTool(async ({ name }) => {
      const client = getClient();
      return toolResult(await client.getCollectionInfo(name));
    }),
  );

  }

  if (isGroupEnabled("points")) {

  server.registerTool(
    "qdrant-upsert-points",
    {
      description: "Insert or update points with vectors and payloads",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        points: z
          .array(
            z.object({
              id: z.union([z.string(), z.number()]).describe("Point ID"),
              vector: z.array(z.number()).describe("Vector"),
              payload: z.record(z.unknown()).optional().describe("Metadata"),
            }),
          )
          .describe("Points to upsert"),
        wait: z.boolean().optional().describe("Wait for completion"),
      },
    },
    safeTool(async ({ collection, points, wait }) => {
      const client = getClient();
      const result = await upsertPoints(
        client,
        collection,
        points,
        wait ?? true,
      );
      return toolResult(result);
    }),
  );

  server.registerTool(
    "qdrant-get-points",
    {
      description: "Retrieve points by ID",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        ids: z.array(z.union([z.string(), z.number()])).describe("Point IDs"),
        with_payload: z.boolean().optional().describe("Include payload"),
        with_vector: z.boolean().optional().describe("Include vector"),
      },
    },
    safeTool(async ({ collection, ids, with_payload, with_vector }) => {
      const client = getClient();
      return toolResult(
        await client.getPoints(
          collection,
          ids,
          with_payload ?? true,
          with_vector ?? false,
        ),
      );
    }),
  );

  server.registerTool(
    "qdrant-delete-points",
    {
      description: "Delete points by ID or filter",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        ids: z
          .array(z.union([z.string(), z.number()]))
          .optional()
          .describe("Point IDs"),
        filter: z.record(z.unknown()).optional().describe("Filter conditions"),
      },
    },
    safeTool(async ({ collection, ids, filter }) => {
      const client = getClient();
      const result = await deletePoints(client, collection, ids, filter);
      return toolResult(result);
    }),
  );

  server.registerTool(
    "qdrant-count-points",
    {
      description: "Count points in a collection",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        filter: z.record(z.unknown()).optional().describe("Filter conditions"),
        exact: z.boolean().optional().describe("Exact count (slower)"),
      },
    },
    safeTool(async ({ collection, filter, exact }) => {
      const client = getClient();
      const result = await countPoints(
        client,
        collection,
        filter,
        exact ?? false,
      );
      return toolResult(result);
    }),
  );

  server.registerTool(
    "qdrant-scroll-points",
    {
      description: "Paginate through points",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        limit: z.number().optional().describe("Max points (default: 10)"),
        offset: z
          .union([z.string(), z.number()])
          .optional()
          .describe("Offset ID"),
        filter: z.record(z.unknown()).optional().describe("Filter conditions"),
        with_payload: z.boolean().optional().describe("Include payload"),
        with_vector: z.boolean().optional().describe("Include vector"),
      },
    },
    safeTool(
      async ({
        collection,
        limit,
        offset,
        filter,
        with_payload,
        with_vector,
      }) => {
        const client = getClient();
        return toolResult(
          await client.scrollPoints(
            collection,
            limit || 10,
            offset,
            filter,
            with_payload ?? true,
            with_vector ?? false,
          ),
        );
      },
    ),
  );

  }

  if (isGroupEnabled("search")) {

  server.registerTool(
    "qdrant-search",
    {
      description: "Raw vector similarity search",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        vector: z.array(z.number()).describe("Query vector"),
        limit: z.number().optional().describe("Max results (default: 10)"),
        filter: z.record(z.unknown()).optional().describe("Filter conditions"),
        with_payload: z.boolean().optional().describe("Include payload"),
        with_vector: z.boolean().optional().describe("Include vector"),
        score_threshold: z.number().optional().describe("Min similarity score"),
      },
    },
    safeTool(
      async ({
        collection,
        vector,
        limit,
        filter,
        with_payload,
        with_vector,
        score_threshold,
      }) => {
        const client = getClient();
        return toolResult(
          await client.search(
            collection,
            vector,
            limit || 10,
            filter,
            with_payload ?? true,
            with_vector ?? false,
            score_threshold,
          ),
        );
      },
    ),
  );

  server.registerTool(
    "qdrant-recommend",
    {
      description: "Find similar points by example IDs (no vector needed)",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        positive: z
          .array(z.union([z.string(), z.number()]))
          .describe("Example point IDs to find similar to"),
        negative: z
          .array(z.union([z.string(), z.number()]))
          .optional()
          .describe("Negative example point IDs"),
        limit: z.number().optional().describe("Max results (default: 10)"),
        filter: z.record(z.unknown()).optional().describe("Filter conditions"),
        with_payload: z.boolean().optional().describe("Include payload"),
        with_vector: z.boolean().optional().describe("Include vector"),
        strategy: z
          .enum(["average_vector", "best_score"])
          .optional()
          .describe("Recommendation strategy"),
        using: z.string().optional().describe("Named vector to use"),
      },
    },
    safeTool(
      async ({
        collection,
        positive,
        negative,
        limit,
        filter,
        with_payload,
        with_vector,
        strategy,
        using,
      }) => {
        const client = getClient();
        return toolResult(
          await client.recommend(
            collection,
            positive,
            negative || [],
            limit || 10,
            filter,
            with_payload ?? true,
            with_vector ?? false,
            strategy,
            using,
          ),
        );
      },
    ),
  );

  server.registerTool(
    "qdrant-query",
    {
      description:
        "Universal query endpoint supporting fusion, re-ranking, and nested prefetch queries",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        prefetch: z
          .union([z.record(z.unknown()), z.array(z.record(z.unknown()))])
          .optional()
          .describe("Prefetch query or array of prefetch queries"),
        query: z
          .union([z.array(z.number()), z.record(z.unknown())])
          .optional()
          .describe(
            "Query vector, object with fusion/order_by, or nested query",
          ),
        filter: z.record(z.unknown()).optional().describe("Filter conditions"),
        limit: z.number().optional().describe("Max results (default: 10)"),
        offset: z.number().optional().describe("Offset for pagination"),
        with_payload: z.boolean().optional().describe("Include payload"),
        with_vector: z.boolean().optional().describe("Include vector"),
        using: z.string().optional().describe("Named vector to use"),
        score_threshold: z.number().optional().describe("Min similarity score"),
      },
    },
    safeTool(async ({ collection, ...queryParams }) => {
      const client = getClient();
      return toolResult(await client.query(collection, queryParams));
    }),
  );

  }

  if (isGroupEnabled("payload")) {

  server.registerTool(
    "qdrant-create-index",
    {
      description: "Create a payload field index to speed up filtered searches",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        field_name: z.string().describe("Payload field name to index"),
        field_schema: z
          .enum([
            "keyword",
            "integer",
            "float",
            "geo",
            "text",
            "bool",
            "datetime",
            "uuid",
          ])
          .optional()
          .describe("Field type (default: keyword)"),
        wait: z.boolean().optional().describe("Wait for completion"),
      },
    },
    safeTool(async ({ collection, field_name, field_schema, wait }) => {
      const client = getClient();
      await client.createPayloadIndex(
        collection,
        field_name,
        field_schema || "keyword",
        wait ?? true,
      );
      return toolResult({ message: `Index created on field '${field_name}'` });
    }),
  );

  server.registerTool(
    "qdrant-delete-index",
    {
      description: "Delete a payload field index",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        field_name: z.string().describe("Payload field name"),
        wait: z.boolean().optional().describe("Wait for completion"),
      },
    },
    safeTool(async ({ collection, field_name, wait }) => {
      const client = getClient();
      await client.deletePayloadIndex(collection, field_name, wait ?? true);
      return toolResult({ message: `Index deleted on field '${field_name}'` });
    }),
  );

  server.registerTool(
    "qdrant-set-payload",
    {
      description:
        "Set or update payload fields on existing points without re-upserting vectors",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        payload: z.record(z.unknown()).describe("Payload fields to set"),
        points: z
          .array(z.union([z.string(), z.number()]))
          .optional()
          .describe("Point IDs to update"),
        filter: z
          .record(z.unknown())
          .optional()
          .describe("Filter to select points"),
        wait: z.boolean().optional().describe("Wait for completion"),
      },
    },
    safeTool(async ({ collection, payload, points, filter, wait }) => {
      const client = getClient();
      const selector = points || filter;
      if (!selector)
        throw new Error("Either points or filter must be provided");
      await client.setPayload(collection, payload, selector, wait ?? true);
      return toolResult({ message: "Payload updated successfully" });
    }),
  );

  server.registerTool(
    "qdrant-delete-payload",
    {
      description: "Delete specific payload keys from points",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        keys: z.array(z.string()).describe("Payload keys to delete"),
        points: z
          .array(z.union([z.string(), z.number()]))
          .optional()
          .describe("Point IDs"),
        filter: z
          .record(z.unknown())
          .optional()
          .describe("Filter to select points"),
        wait: z.boolean().optional().describe("Wait for completion"),
      },
    },
    safeTool(async ({ collection, keys, points, filter, wait }) => {
      const client = getClient();
      const selector = points || filter;
      if (!selector)
        throw new Error("Either points or filter must be provided");
      await client.deletePayload(collection, keys, selector, wait ?? true);
      return toolResult({ message: "Payload keys deleted successfully" });
    }),
  );

  }

  if (isGroupEnabled("collections")) {

  server.registerTool(
    "qdrant-update-collection",
    {
      description: "Update collection parameters (HNSW, optimizer, etc.)",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        params: z
          .record(z.unknown())
          .describe("Collection parameters to update"),
      },
    },
    safeTool(async ({ collection, params }) => {
      const client = getClient();
      await client.updateCollection(collection, params);
      return toolResult({
        message: `Collection '${collection}' updated successfully`,
      });
    }),
  );

  }

  if (isGroupEnabled("search")) {

  server.registerTool(
    "qdrant-search-batch",
    {
      description: "Execute multiple vector searches in a single request",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        searches: z
          .array(z.record(z.unknown()))
          .describe("Array of search requests"),
      },
    },
    safeTool(async ({ collection, searches }) => {
      const client = getClient();
      return toolResult(await client.searchBatch(collection, searches));
    }),
  );

  server.registerTool(
    "qdrant-search-groups",
    {
      description: "Search with results grouped by a payload field",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        vector: z.array(z.number()).describe("Query vector"),
        group_by: z.string().describe("Payload field to group by"),
        limit: z.number().optional().describe("Max groups (default: 5)"),
        group_size: z
          .number()
          .optional()
          .describe("Points per group (default: 3)"),
        filter: z.record(z.unknown()).optional().describe("Filter conditions"),
        with_payload: z.boolean().optional().describe("Include payload"),
        with_vector: z.boolean().optional().describe("Include vector"),
      },
    },
    safeTool(
      async ({
        collection,
        vector,
        group_by,
        limit,
        group_size,
        filter,
        with_payload,
        with_vector,
      }) => {
        const client = getClient();
        return toolResult(
          await client.searchGroups(
            collection,
            vector,
            group_by,
            limit || 5,
            group_size || 3,
            filter,
            with_payload ?? true,
            with_vector ?? false,
          ),
        );
      },
    ),
  );

  server.registerTool(
    "qdrant-discover",
    {
      description:
        "Context-based exploration using positive/negative point pairs",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        target: z
          .union([z.string(), z.number(), z.array(z.number())])
          .describe("Target point ID or vector"),
        context: z
          .array(z.record(z.unknown()))
          .describe("Context pairs (positive/negative examples)"),
        limit: z.number().optional().describe("Max results (default: 10)"),
        filter: z.record(z.unknown()).optional().describe("Filter conditions"),
        with_payload: z.boolean().optional().describe("Include payload"),
        with_vector: z.boolean().optional().describe("Include vector"),
      },
    },
    safeTool(
      async ({
        collection,
        target,
        context,
        limit,
        filter,
        with_payload,
        with_vector,
      }) => {
        const client = getClient();
        return toolResult(
          await client.discover(
            collection,
            target,
            context,
            limit || 10,
            filter,
            with_payload ?? true,
            with_vector ?? false,
          ),
        );
      },
    ),
  );

  }

  if (isGroupEnabled("collections")) {

  server.registerTool(
    "qdrant-collection-exists",
    {
      description: "Check if a collection exists",
      inputSchema: { name: z.string().describe("Collection name") },
    },
    safeTool(async ({ name }) => {
      const client = getClient();
      const exists = await client.collectionExists(name);
      return toolResult({ exists });
    }),
  );

  }

  if (isGroupEnabled("admin")) {

  server.registerTool(
    "qdrant-list-aliases",
    {
      description: "List all aliases or aliases for a specific collection",
      inputSchema: {
        collection: z
          .string()
          .optional()
          .describe("Collection name (omit to list all aliases)"),
      },
    },
    safeTool(async ({ collection }) => {
      const client = getClient();
      if (collection) {
        return toolResult(await client.listCollectionAliases(collection));
      }
      return toolResult(await client.listAliases());
    }),
  );

  server.registerTool(
    "qdrant-update-aliases",
    {
      description: "Create, rename, or delete collection aliases",
      inputSchema: {
        actions: z
          .array(z.record(z.unknown()))
          .describe(
            "Alias actions (e.g. [{create_alias: {collection_name, alias_name}}])",
          ),
      },
    },
    safeTool(async ({ actions }) => {
      const client = getClient();
      await client.updateAliases(actions);
      return toolResult({ message: "Aliases updated successfully" });
    }),
  );

  server.registerTool(
    "qdrant-list-snapshots",
    {
      description: "List snapshots for a collection",
      inputSchema: { collection: z.string().describe("Collection name") },
    },
    safeTool(async ({ collection }) => {
      const client = getClient();
      return toolResult(await client.listSnapshots(collection));
    }),
  );

  server.registerTool(
    "qdrant-create-snapshot",
    {
      description: "Create a snapshot of a collection for backup",
      inputSchema: {
        collection: z.string().describe("Collection name"),
        wait: z.boolean().optional().describe("Wait for completion"),
      },
    },
    safeTool(async ({ collection, wait }) => {
      const client = getClient();
      return toolResult(await client.createSnapshot(collection, wait ?? true));
    }),
  );

  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
}
