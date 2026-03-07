import { QdrantClient as GrpcClient } from "@qdrant/qdrant-js/grpc";

// --- gRPC protobuf conversion helpers ---

export function toPointId(id) {
  return typeof id === "string"
    ? { pointIdOptions: { case: "uuid", value: id } }
    : { pointIdOptions: { case: "num", value: BigInt(id) } };
}

export function fromPointId(id) {
  if (!id) return undefined;
  const opts = id.pointIdOptions;
  if (opts?.case === "uuid") return opts.value;
  if (opts?.case === "num") return opts.value?.toString();
  return id?.uuid || id?.num?.toString();
}

export function toPayload(obj) {
  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) => {
      if (typeof v === "string") return [k, { kind: { case: "stringValue", value: v } }];
      if (typeof v === "number") {
        return Number.isInteger(v)
          ? [k, { kind: { case: "integerValue", value: BigInt(v) } }]
          : [k, { kind: { case: "doubleValue", value: v } }];
      }
      if (typeof v === "boolean") return [k, { kind: { case: "boolValue", value: v } }];
      return [k, { kind: { case: "stringValue", value: JSON.stringify(v) } }];
    }),
  );
}

export function fromPayload(payload) {
  if (!payload) return null;
  return Object.fromEntries(
    Object.entries(payload).map(([k, v]) => {
      if (v?.kind) {
        const kind = v.kind;
        if (kind.case === "stringValue") return [k, kind.value];
        if (kind.case === "integerValue") return [k, kind.value?.toString()];
        if (kind.case === "doubleValue") return [k, kind.value];
        if (kind.case === "boolValue") return [k, kind.value];
        return [k, undefined];
      }
      return [
        k,
        v?.stringValue ??
          v?.integerValue?.toString() ??
          v?.doubleValue ??
          v?.boolValue,
      ];
    }),
  );
}

// Convert REST-style match value to gRPC Match protobuf
function toMatchValue(match) {
  if (!match) return undefined;
  const v = match.value;
  if (typeof v === "string") return { matchValue: { case: "keyword", value: v } };
  if (typeof v === "number") return { matchValue: { case: "integer", value: BigInt(v) } };
  if (typeof v === "boolean") return { matchValue: { case: "boolean", value: v } };
  return undefined;
}

// Convert REST-style filter to gRPC Filter protobuf
export function toGrpcFilter(filter) {
  if (!filter) return undefined;
  const convertCondition = (c) => {
    if (c.key && c.match) {
      return { conditionOneOf: { case: "field", value: { key: c.key, match: toMatchValue(c.match) } } };
    }
    if (c.key && c.range) {
      return { conditionOneOf: { case: "field", value: { key: c.key, range: c.range } } };
    }
    if (c.is_empty) {
      return { conditionOneOf: { case: "isEmpty", value: { key: c.is_empty.key } } };
    }
    if (c.has_id) {
      return { conditionOneOf: { case: "hasId", value: { hasId: c.has_id.map(toPointId) } } };
    }
    // Nested filter
    if (c.filter || c.must || c.should || c.must_not) {
      return { conditionOneOf: { case: "filter", value: toGrpcFilter(c.filter || c) } };
    }
    return c;
  };
  const result = {};
  if (filter.must) result.must = filter.must.map(convertCondition);
  if (filter.should) result.should = filter.should.map(convertCondition);
  if (filter.must_not) result.mustNot = filter.must_not.map(convertCondition);
  return result;
}

export function createGrpcWrapper(config) {
  const clientConfig = { url: config.qdrantUrl, checkCompatibility: false };
  if (config.qdrantApiKey) clientConfig.apiKey = config.qdrantApiKey;
  const client = new GrpcClient(clientConfig);

  return {
    protocol: "grpc",

    async listCollections() {
      const response = await client.api("collections").list({});
      return response.collections;
    },

    async createCollection(
      name,
      vectorSize,
      distance = "Cosine",
      onDisk = false,
    ) {
      const distanceMap = { Cosine: 1, Euclid: 2, Dot: 3 };
      await client.api("collections").create({
        collectionName: name,
        vectorsConfig: {
          config: {
            case: "params",
            value: {
              size: BigInt(vectorSize),
              distance: distanceMap[distance] || 1,
              onDisk,
            },
          },
        },
      });
    },

    async deleteCollection(name) {
      await client.api("collections").delete({ collectionName: name });
    },

    async getCollectionInfo(name) {
      const response = await client
        .api("collections")
        .get({ collectionName: name });
      return response.result;
    },

    async upsert(collection, points, wait = true) {
      const formattedPoints = points.map((p) => ({
        id: toPointId(p.id),
        vectors: {
          vectorsOptions: {
            case: "vector",
            value: {
              data: p.vector,
              vector: { case: "dense", value: { data: p.vector } },
            },
          },
        },
        ...(p.payload && { payload: toPayload(p.payload) }),
      }));
      await client.api("points").upsert({
        collectionName: collection,
        wait,
        points: formattedPoints,
      });
    },

    async getPoints(collection, ids, withPayload = true, withVector = false) {
      const response = await client.api("points").get({
        collectionName: collection,
        ids: ids.map(toPointId),
        withPayload: {
          selectorOptions: { case: "enable", value: withPayload },
        },
        withVectors: { selectorOptions: { case: "enable", value: withVector } },
      });
      return response.result.map((p) => ({
        id: fromPointId(p.id),
        payload: fromPayload(p.payload),
        vector: p.vectors?.vectorsOptions?.value?.vector?.value?.data,
      }));
    },

    async deletePoints(collection, ids = null, filter = null) {
      const params = { collectionName: collection, wait: true };
      if (ids) {
        params.points = {
          pointsSelectorOneOf: {
            case: "points",
            value: { ids: ids.map(toPointId) },
          },
        };
      } else {
        params.points = {
          pointsSelectorOneOf: { case: "filter", value: toGrpcFilter(filter) },
        };
      }
      await client.api("points").delete(params);
    },

    async countPoints(collection, filter = null, exact = false) {
      const params = { collectionName: collection, exact };
      if (filter) params.filter = filter;
      const response = await client.api("points").count(params);
      return response.result?.count?.toString() || "0";
    },

    async scrollPoints(
      collection,
      limit = 10,
      offset = null,
      filter = null,
      withPayload = true,
      withVector = false,
    ) {
      const params = {
        collectionName: collection,
        limit,
        withPayload: {
          selectorOptions: { case: "enable", value: withPayload },
        },
        withVectors: { selectorOptions: { case: "enable", value: withVector } },
      };
      if (offset) params.offset = toPointId(offset);
      if (filter) params.filter = filter;
      const response = await client.api("points").scroll(params);
      return {
        points: response.result.map((p) => ({
          id: fromPointId(p.id),
          payload: fromPayload(p.payload),
          vector: p.vectors?.vectorsOptions?.value?.vector?.value?.data,
        })),
        nextOffset: fromPointId(response.nextPageOffset),
      };
    },

    async search(
      collection,
      vector,
      limit = 10,
      filter = null,
      withPayload = true,
      withVector = false,
      scoreThreshold = null,
    ) {
      const params = {
        collectionName: collection,
        vector,
        limit: BigInt(limit),
        withPayload: {
          selectorOptions: { case: "enable", value: withPayload },
        },
        withVectors: { selectorOptions: { case: "enable", value: withVector } },
      };
      if (filter) params.filter = filter;
      if (scoreThreshold !== null) params.scoreThreshold = scoreThreshold;
      const response = await client.api("points").search(params);
      return response.result.map((r) => ({
        id: fromPointId(r.id),
        score: r.score,
        payload: fromPayload(r.payload),
        vector: r.vectors?.vectorsOptions?.value?.vector?.value?.data,
      }));
    },

    async recommend(collection, positive, negative = [], limit = 10, filter = null, withPayload = true, withVector = false, strategy = null, using = null) {
      const params = {
        collectionName: collection,
        positive: positive.map(toPointId),
        limit: BigInt(limit),
        withPayload: { selectorOptions: { case: "enable", value: withPayload } },
        withVectors: { selectorOptions: { case: "enable", value: withVector } },
      };
      if (negative.length) params.negative = negative.map(toPointId);
      if (filter) params.filter = filter;
      if (strategy) params.strategy = strategy === "average_vector" ? 0 : 1;
      if (using) params.using = using;
      const response = await client.api("points").recommend(params);
      return response.result.map((r) => ({
        id: fromPointId(r.id),
        score: r.score,
        payload: fromPayload(r.payload),
        vector: r.vectors?.vectorsOptions?.value?.vector?.value?.data,
      }));
    },

    async query(collection, queryParams) {
      const params = {
        collectionName: collection,
      };
      if (Array.isArray(queryParams.query)) {
        params.query = { variant: { case: "nearest", value: { variant: { case: "dense", value: { data: queryParams.query } } } } };
      } else if (queryParams.query) {
        params.query = queryParams.query;
      }
      if (queryParams.limit) params.limit = BigInt(queryParams.limit);
      if (queryParams.filter) params.filter = queryParams.filter;
      if (queryParams.with_payload !== undefined) {
        params.withPayload = { selectorOptions: { case: "enable", value: queryParams.with_payload } };
      }
      if (queryParams.with_vector !== undefined) {
        params.withVectors = { selectorOptions: { case: "enable", value: queryParams.with_vector } };
      }
      const response = await client.api("points").query(params);
      return {
        points: response.result.map((r) => ({
          id: fromPointId(r.id),
          score: r.score,
          payload: fromPayload(r.payload),
          vector: r.vectors?.vectorsOptions?.value?.vector?.value?.data,
        })),
      };
    },

    async createPayloadIndex(collection, fieldName, fieldSchema = "keyword", wait = true) {
      const schemaMap = { keyword: 0, integer: 1, float: 2, geo: 3, text: 4, bool: 5, datetime: 6, uuid: 7 };
      await client.api("points").createFieldIndex({
        collectionName: collection,
        wait,
        fieldName,
        fieldType: schemaMap[fieldSchema] ?? 0,
      });
    },

    async deletePayloadIndex(collection, fieldName, wait = true) {
      await client.api("points").deleteFieldIndex({
        collectionName: collection,
        wait,
        fieldName,
      });
    },

    async setPayload(collection, payload, pointsOrFilter, wait = true) {
      const params = {
        collectionName: collection,
        wait,
        payload: toPayload(payload),
      };
      if (Array.isArray(pointsOrFilter)) {
        params.pointsSelector = {
          pointsSelectorOneOf: { case: "points", value: { ids: pointsOrFilter.map(toPointId) } },
        };
      } else {
        params.pointsSelector = {
          pointsSelectorOneOf: { case: "filter", value: pointsOrFilter },
        };
      }
      await client.api("points").setPayload(params);
    },

    async deletePayload(collection, keys, pointsOrFilter, wait = true) {
      const params = {
        collectionName: collection,
        wait,
        keys,
      };
      if (Array.isArray(pointsOrFilter)) {
        params.pointsSelector = {
          pointsSelectorOneOf: { case: "points", value: { ids: pointsOrFilter.map(toPointId) } },
        };
      } else {
        params.pointsSelector = {
          pointsSelectorOneOf: { case: "filter", value: pointsOrFilter },
        };
      }
      await client.api("points").deletePayload(params);
    },

    async updateCollection(collection, params) {
      const grpcParams = { collectionName: collection };
      if (params.optimizers_config) {
        grpcParams.optimizersConfig = {};
        const oc = params.optimizers_config;
        if (oc.indexing_threshold !== undefined) grpcParams.optimizersConfig.indexingThreshold = BigInt(oc.indexing_threshold);
        if (oc.deleted_threshold !== undefined) grpcParams.optimizersConfig.deletedThreshold = oc.deleted_threshold;
        if (oc.vacuum_min_vector_number !== undefined) grpcParams.optimizersConfig.vacuumMinVectorNumber = BigInt(oc.vacuum_min_vector_number);
        if (oc.max_segment_size !== undefined) grpcParams.optimizersConfig.maxSegmentSize = BigInt(oc.max_segment_size);
        if (oc.memmap_threshold !== undefined) grpcParams.optimizersConfig.memmapThreshold = BigInt(oc.memmap_threshold);
        if (oc.max_optimization_threads !== undefined) grpcParams.optimizersConfig.maxOptimizationThreads = BigInt(oc.max_optimization_threads);
      }
      await client.api("collections").update(grpcParams);
    },

    async searchBatch(collection, searches) {
      const formattedSearches = searches.map((s) => ({
        collectionName: collection,
        vector: s.vector,
        limit: BigInt(s.limit || 10),
        withPayload: s.withPayload ?? { selectorOptions: { case: "enable", value: true } },
        withVectors: s.withVectors ?? { selectorOptions: { case: "enable", value: false } },
      }));
      const response = await client.api("points").searchBatch({
        collectionName: collection,
        searchPoints: formattedSearches,
      });
      return response.result.map((batch) =>
        batch.result.map((r) => ({
          id: fromPointId(r.id),
          score: r.score,
          payload: fromPayload(r.payload),
          vector: r.vectors?.vectorsOptions?.value?.vector?.value?.data,
        }))
      );
    },

    async searchGroups(collection, vector, groupBy, limit = 5, groupSize = 3, filter = null, withPayload = true, withVector = false) {
      const params = {
        collectionName: collection,
        vector,
        groupBy,
        limit: Number(limit),
        groupSize: Number(groupSize),
        withPayload: { selectorOptions: { case: "enable", value: withPayload } },
        withVectors: { selectorOptions: { case: "enable", value: withVector } },
      };
      if (filter) params.filter = filter;
      const response = await client.api("points").searchGroups(params);
      return response.result;
    },

    async discover(collection, target, context, limit = 10, filter = null, withPayload = true, withVector = false) {
      const toVectorExample = (v) => {
        if (Array.isArray(v)) return { example: { case: "vector", value: { data: v, vector: { case: "dense", value: { data: v } } } } };
        return { example: { case: "id", value: toPointId(v) } };
      };
      const params = {
        collectionName: collection,
        target: { target: { case: "single", value: toVectorExample(target) } },
        context: context.map((c) => ({
          positive: toVectorExample(c.positive),
          negative: toVectorExample(c.negative),
        })),
        limit: BigInt(limit),
        withPayload: { selectorOptions: { case: "enable", value: withPayload } },
        withVectors: { selectorOptions: { case: "enable", value: withVector } },
      };
      if (filter) params.filter = filter;
      const response = await client.api("points").discover(params);
      return response.result.map((r) => ({
        id: fromPointId(r.id),
        score: r.score,
        payload: fromPayload(r.payload),
        vector: r.vectors?.vectorsOptions?.value?.vector?.value?.data,
      }));
    },

    async collectionExists(name) {
      const response = await client.api("collections").collectionExists({ collectionName: name });
      return response.result?.exists ?? false;
    },

    async listAliases() {
      const response = await client.api("collections").listAliases({});
      return (response.aliases || []).map((a) => ({
        alias_name: a.aliasName ?? a.alias_name,
        collection_name: a.collectionName ?? a.collection_name,
      }));
    },

    async listCollectionAliases(collection) {
      const response = await client.api("collections").listCollectionAliases({ collectionName: collection });
      return (response.aliases || []).map((a) => ({
        alias_name: a.aliasName ?? a.alias_name,
        collection_name: a.collectionName ?? a.collection_name,
      }));
    },

    async updateAliases(actions) {
      const grpcActions = actions.map((a) => {
        if (a.create_alias) {
          return { action: { case: "createAlias", value: { collectionName: a.create_alias.collection_name, aliasName: a.create_alias.alias_name } } };
        }
        if (a.delete_alias) {
          return { action: { case: "deleteAlias", value: { aliasName: a.delete_alias.alias_name } } };
        }
        if (a.rename_alias) {
          return { action: { case: "renameAlias", value: { oldAliasName: a.rename_alias.old_alias_name, newAliasName: a.rename_alias.new_alias_name } } };
        }
        return a;
      });
      await client.api("collections").updateAliases({ actions: grpcActions });
    },

    async listSnapshots(collection) {
      const response = await client.api("snapshots").list({ collectionName: collection });
      return response.snapshotDescriptions;
    },

    async createSnapshot(collection, wait = true) {
      const response = await client.api("snapshots").create({ collectionName: collection });
      return response.snapshotDescription;
    },
  };
}
