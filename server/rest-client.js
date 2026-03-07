import { QdrantClient as RestClient } from "@qdrant/qdrant-js";

export function createRestWrapper(config) {
  const clientConfig = { url: config.qdrantUrl, checkCompatibility: false };
  if (config.qdrantApiKey) clientConfig.apiKey = config.qdrantApiKey;
  const client = new RestClient(clientConfig);

  return {
    protocol: "rest",

    async listCollections() {
      const response = await client.getCollections();
      return response.collections;
    },

    async createCollection(name, vectorSize, distance = "Cosine", onDisk = false) {
      await client.createCollection(name, {
        vectors: {
          size: vectorSize,
          distance,
          on_disk: onDisk,
        },
      });
    },

    async deleteCollection(name) {
      await client.deleteCollection(name);
    },

    async getCollectionInfo(name) {
      return client.getCollection(name);
    },

    async upsert(collection, points, wait = true) {
      await client.upsert(collection, {
        wait,
        points: points.map((p) => ({
          id: p.id,
          vector: p.vector,
          ...(p.payload && { payload: p.payload }),
        })),
      });
    },

    async getPoints(collection, ids, withPayload = true, withVector = false) {
      const results = await client.retrieve(collection, {
        ids,
        with_payload: withPayload,
        with_vector: withVector,
      });
      return results.map((p) => ({
        id: p.id,
        payload: p.payload || null,
        vector: p.vector || undefined,
      }));
    },

    async deletePoints(collection, ids = null, filter = null) {
      if (ids) {
        await client.delete(collection, { wait: true, points: ids });
      } else {
        await client.delete(collection, { wait: true, filter });
      }
    },

    async countPoints(collection, filter = null, exact = false) {
      const params = { exact };
      if (filter) params.filter = filter;
      const response = await client.count(collection, params);
      return response.count?.toString() || "0";
    },

    async scrollPoints(collection, limit = 10, offset = null, filter = null, withPayload = true, withVector = false) {
      const params = {
        limit,
        with_payload: withPayload,
        with_vector: withVector,
      };
      if (offset) params.offset = offset;
      if (filter) params.filter = filter;
      const response = await client.scroll(collection, params);
      return {
        points: (response.points || []).map((p) => ({
          id: p.id,
          payload: p.payload || null,
          vector: p.vector || undefined,
        })),
        nextOffset: response.next_page_offset,
      };
    },

    async search(collection, vector, limit = 10, filter = null, withPayload = true, withVector = false, scoreThreshold = null) {
      const params = {
        vector,
        limit,
        with_payload: withPayload,
        with_vector: withVector,
      };
      if (filter) params.filter = filter;
      if (scoreThreshold !== null) params.score_threshold = scoreThreshold;
      const results = await client.search(collection, params);
      return results.map((r) => ({
        id: r.id,
        score: r.score,
        payload: r.payload || null,
        vector: r.vector || undefined,
      }));
    },

    async recommend(collection, positive, negative = [], limit = 10, filter = null, withPayload = true, withVector = false, strategy = null, using = null) {
      const params = {
        positive,
        limit,
        with_payload: withPayload,
        with_vector: withVector,
      };
      if (negative.length) params.negative = negative;
      if (filter) params.filter = filter;
      if (strategy) params.strategy = strategy;
      if (using) params.using = using;
      const results = await client.recommend(collection, params);
      return results.map((r) => ({
        id: r.id,
        score: r.score,
        payload: r.payload || null,
        vector: r.vector || undefined,
      }));
    },

    async query(collection, queryParams) {
      const { prefetch, query, filter, limit, offset, with_payload, with_vector, using, score_threshold, lookup_from } = queryParams;
      const params = {};
      if (prefetch) params.prefetch = prefetch;
      if (query) params.query = query;
      if (filter) params.filter = filter;
      if (limit) params.limit = limit;
      if (offset) params.offset = offset;
      if (with_payload !== undefined) params.with_payload = with_payload;
      if (with_vector !== undefined) params.with_vector = with_vector;
      if (using) params.using = using;
      if (score_threshold !== undefined) params.score_threshold = score_threshold;
      if (lookup_from) params.lookup_from = lookup_from;
      return client.query(collection, params);
    },

    async createPayloadIndex(collection, fieldName, fieldSchema = "keyword", wait = true) {
      return client.createPayloadIndex(collection, {
        wait,
        field_name: fieldName,
        field_schema: fieldSchema,
      });
    },

    async deletePayloadIndex(collection, fieldName, wait = true) {
      return client.deletePayloadIndex(collection, fieldName, { wait });
    },

    async setPayload(collection, payload, pointsOrFilter, wait = true) {
      const params = { payload, wait };
      if (Array.isArray(pointsOrFilter)) {
        params.points = pointsOrFilter;
      } else {
        params.filter = pointsOrFilter;
      }
      return client.setPayload(collection, params);
    },

    async deletePayload(collection, keys, pointsOrFilter, wait = true) {
      const params = { keys, wait };
      if (Array.isArray(pointsOrFilter)) {
        params.points = pointsOrFilter;
      } else {
        params.filter = pointsOrFilter;
      }
      return client.deletePayload(collection, params);
    },

    async updateCollection(collection, params) {
      return client.updateCollection(collection, params);
    },

    async searchBatch(collection, searches) {
      return client.searchBatch(collection, { searches });
    },

    async searchGroups(collection, vector, groupBy, limit = 5, groupSize = 3, filter = null, withPayload = true, withVector = false) {
      const params = {
        vector,
        group_by: groupBy,
        limit,
        group_size: groupSize,
        with_payload: withPayload,
        with_vector: withVector,
      };
      if (filter) params.filter = filter;
      return client.searchPointGroups(collection, params);
    },

    async discover(collection, target, context, limit = 10, filter = null, withPayload = true, withVector = false) {
      const params = {
        target,
        context,
        limit,
        with_payload: withPayload,
        with_vector: withVector,
      };
      if (filter) params.filter = filter;
      return client.discoverPoints(collection, params);
    },

    async collectionExists(name) {
      const result = await client.collectionExists(name);
      return result.exists;
    },

    async listAliases() {
      return client.getAliases();
    },

    async listCollectionAliases(collection) {
      return client.getCollectionAliases(collection);
    },

    async updateAliases(actions) {
      return client.updateCollectionAliases({ actions });
    },

    async listSnapshots(collection) {
      return client.listSnapshots(collection);
    },

    async createSnapshot(collection, wait = true) {
      return client.createSnapshot(collection, { wait });
    },
  };
}
