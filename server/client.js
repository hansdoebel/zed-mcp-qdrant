import { createGrpcWrapper } from "./grpc-client.js";
import { createRestWrapper } from "./rest-client.js";

export function createQdrantClient(config) {
  if (config.transportProtocol === "rest") {
    return createRestWrapper(config);
  }
  return createGrpcWrapper(config);
}
