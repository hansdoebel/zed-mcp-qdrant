# Test Coverage

## Running Tests

```bash
# Unit tests (no external services needed)
cd server && bun run test:unit

# Integration tests (requires Qdrant + embedding server)
bun run qdrant:start
# start embedding server: llama-server --embedding --model ~/models/nomic-embed-text-v1.5.Q8_0.gguf --port 8080
bun run test:integration

# All tests
bun run test
```

## Unit Tests

Located in `server/tests/unit/`. These tests do not require any external services.

### helpers.test.ts (32 tests)

- **toPointId**: converts string to UUID point ID, converts number to BigInt point ID, handles zero
- **fromPointId**: extracts UUID/BigInt from new and legacy formats, handles null/undefined/empty
- **toPayload**: converts string/integer/float/boolean values, JSON-stringifies arrays/objects, handles empty/multiple fields
- **fromPayload**: extracts string/integer/double/boolean values, handles null/undefined/empty, multiple fields
- **normalizeQdrantUrl**: returns defaults for empty/null/undefined, adds default ports, preserves existing ports, handles cloud URLs, throws on invalid
- **normalizeEmbeddingServerUrl**: returns defaults, normalizes URLs, strips paths, throws on invalid

### config.test.ts (6 tests)

- **createConfig**: returns defaults with no env, uses rest defaults, normalizes transport protocol, passes through all env vars, normalizes URLs

### client.test.ts (2 tests)

- **createQdrantClient**: returns grpc wrapper by default, returns rest wrapper when protocol is rest

### operations.test.ts (13 tests)

- **createCollection**: returns success message
- **deleteCollection**: returns success message
- **upsertPoints**: returns count in message
- **deletePoints**: throws without ids/filter, succeeds with ids, succeeds with filter
- **countPoints**: returns count from client
- **semanticSearch**: maps results to expected shape, excludes text from metadata, handles null payload
- **semanticStore**: returns id and success message, passes embedding and payload to client.upsert

## Integration Tests

Located in `server/tests/integration/`. These tests require a running Qdrant instance and (for semantic tests) an embedding server.

### collection.test.ts

- createCollection creates a new collection
- listCollections includes the created collection
- getCollectionInfo returns collection details
- deleteCollection removes the collection
- getCollectionInfo throws for non-existent collection
- createCollection with different distance metrics (Euclid, Dot)

### points.test.ts

- upsertPoints inserts points
- countPoints returns correct count
- getPoints retrieves points by ID with payload
- getPoints retrieves points by ID with vector
- getPoints retrieves multiple points
- scrollPoints paginates through points
- searchPoints finds similar vectors
- searchPoints respects limit
- upsertPoints updates existing point
- deletePoints removes specific points
- deletePoints throws when neither ids nor filter provided
- upsertPoints with numeric IDs
- deletePoints with filter removes matching points (REST only)

### semantic.test.ts

Requires an embedding server (llama.cpp with nomic-embed-text).

- getEmbedding returns vector from embedding server
- getEmbedding returns consistent vector size
- semanticStore stores text with auto-generated embedding
- semanticStore stores multiple texts
- semanticStore with empty metadata
- stored texts are counted correctly
- semanticSearch finds semantically similar texts
- semanticSearch returns results with metadata
- semanticSearch respects limit parameter
- semanticSearch returns scores in descending order
- store and retrieve with special characters
- store and retrieve with unicode
- search on empty collection returns empty results
- store after search on empty collection works

### advanced.test.ts

- **Payload Operations**: setPayload, deletePayload, createPayloadIndex, deletePayloadIndex
- **Collection Exists**: collectionExists returns true/false
- **Recommend**: recommend with positive IDs, respects limit
- **Update Collection**: updateCollection with optimizer config
- **Aliases**: listAliases, updateAliases (create/delete), listCollectionAliases
- **Snapshots**: listSnapshots, createSnapshot

### search-advanced.test.ts

- **Search Batch**: searchBatch executes multiple searches
- **Search Groups**: searchGroups groups results by payload field
- **Discover**: discover returns results with target and context
- **Query**: query with vector returns results

## MCP Tools Test Coverage

| MCP Tool | Client Method | Test File | Status |
|---|---|---|---|
| qdrant-store | semanticStore | semantic.test.ts | Covered |
| qdrant-find | semanticSearch | semantic.test.ts | Covered |
| qdrant-list-collections | listCollections | collection.test.ts | Covered |
| qdrant-create-collection | createCollection | collection.test.ts | Covered |
| qdrant-delete-collection | deleteCollection | collection.test.ts | Covered |
| qdrant-get-collection-info | getCollectionInfo | collection.test.ts | Covered |
| qdrant-upsert-points | upsertPoints | points.test.ts | Covered |
| qdrant-get-points | getPoints | points.test.ts | Covered |
| qdrant-delete-points | deletePoints | points.test.ts | Covered |
| qdrant-count-points | countPoints | points.test.ts | Covered |
| qdrant-scroll-points | scrollPoints | points.test.ts | Covered |
| qdrant-search | search | points.test.ts | Covered |
| qdrant-recommend | recommend | advanced.test.ts | Covered |
| qdrant-query | query | search-advanced.test.ts | Covered |
| qdrant-search-batch | searchBatch | search-advanced.test.ts | Covered |
| qdrant-search-groups | searchGroups | search-advanced.test.ts | Covered |
| qdrant-discover | discover | search-advanced.test.ts | Covered |
| qdrant-create-index | createPayloadIndex | advanced.test.ts | Covered |
| qdrant-delete-index | deletePayloadIndex | advanced.test.ts | Covered |
| qdrant-set-payload | setPayload | advanced.test.ts | Covered |
| qdrant-delete-payload | deletePayload | advanced.test.ts | Covered |
| qdrant-update-collection | updateCollection | advanced.test.ts | Covered |
| qdrant-collection-exists | collectionExists | advanced.test.ts | Covered |
| qdrant-list-aliases | listAliases, listCollectionAliases | advanced.test.ts | Covered |
| qdrant-update-aliases | updateAliases | advanced.test.ts | Covered |
| qdrant-list-snapshots | listSnapshots | advanced.test.ts | Covered |
| qdrant-create-snapshot | createSnapshot | advanced.test.ts | Covered |

## Summary

- **Unit tests**: 65 tests across 4 files (no external services needed)
- **Integration tests**: 54 tests across 5 files (requires Qdrant + embedding server)
- **Total**: 119 tests
