# Development

Guide for developing and testing the Qdrant MCP extension for Zed. The extension consists of a Rust Zed extension (compiled to WASM) and a Bun/TypeScript MCP server that communicates with Qdrant via gRPC and generates embeddings via llama.cpp.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Project Structure](#project-structure)
- [Setting Up Qdrant](#setting-up-qdrant)
- [Setting Up llama.cpp](#setting-up-llamacpp)
- [Environment Variables](#environment-variables)
- [Building](#building)
- [Running Tests](#running-tests)
- [Updating Dependencies](#updating-dependencies)

## Prerequisites

- [Rust](https://www.rust-lang.org/tools/install) (edition 2021) with `wasm32-wasip1` target
- [Bun](https://bun.sh/) (for the MCP server)
- A running [Qdrant](#setting-up-qdrant) instance
- A running [llama.cpp](#setting-up-llamacpp) embedding server

## Project Structure

- `Cargo.toml` — Rust Zed extension (compiled to cdylib/WASM)
- `server/` — Bun/TypeScript MCP server
- `server/index.js` — Server entry point and all tool handlers
- `server/tests/` — Unit, integration, and e2e tests

## Setting Up Qdrant

You can use any of the following options. All connect via gRPC on port `6334`.

### Qdrant Cloud

1. Sign up at https://cloud.qdrant.io
2. Create a cluster
3. Set `QDRANT_URL` and `QDRANT_API_KEY` in your `.env` file

```env
QDRANT_URL=https://your-cluster.cloud.qdrant.io
QDRANT_API_KEY=your-api-key
```

### Local with Docker

```bash
docker run -p 6333:6333 -p 6334:6334 qdrant/qdrant
```

No API key needed. The server defaults to `http://localhost:6334`.

### Qdrant Binary

Download the latest binary from [Qdrant releases](https://github.com/qdrant/qdrant/releases/latest):
- Apple Silicon (M1/M2/M3/M4): `qdrant-aarch64-apple-darwin.tar.gz`
- Intel Mac: `qdrant-x86_64-apple-darwin.tar.gz`
- Linux: `qdrant-x86_64-unknown-linux-gnu.tar.gz`

```bash
tar -xzf qdrant-*.tar.gz
./qdrant
```

Starts on ports `6333` (HTTP) and `6334` (gRPC). No API key needed.

## Setting Up llama.cpp

1. **Install llama.cpp**

   macOS:
   ```bash
   brew install llama.cpp
   ```

   Or build from source: https://github.com/ggml-org/llama.cpp#build

2. **Download an embedding model** (GGUF format)

   Any GGUF embedding model works. For example, [snowflake-arctic-embed2](https://huggingface.co/Snowflake/snowflake-arctic-embed-m-v2.0) or [nomic-embed-text](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5-GGUF).

3. **Start the embedding server**
   ```bash
   llama-server -m snowflake-arctic-embed2.gguf --embeddings --port 8080
   ```

   The `--embeddings` flag restricts the server to embedding-only mode. The server exposes an OpenAI-compatible `/v1/embeddings` endpoint.

## Environment Variables

Copy `.env.example` to `.env` and configure as needed:

| Variable | Default | Description |
|----------|---------|-------------|
| `QDRANT_URL` | — | Qdrant server URL |
| `QDRANT_API_KEY` | — | API key (required for Qdrant Cloud, optional for local) |
| `COLLECTION_NAME` | — | Vector collection name |
| `EMBEDDING_SERVER_URL` | — | URL of any OpenAI-compatible embedding server |
| `EMBEDDING_API_KEY` | — | Optional API key for the embedding server |
| `EMBEDDING_MODEL` | — | Model name passed to the embedding server |

## Building

Build the Rust extension:

```bash
cargo build --release --target wasm32-wasip1
```

## Running Tests

```bash
cd server
bun test              # all tests
```

### Test Subsets

```bash
bun test tests/unit          # unit tests (no servers needed)
bun test tests/integration   # integration tests
bun test tests/e2e           # end-to-end tests
```

Integration and e2e tests require running Qdrant and llama.cpp instances.

## Updating Dependencies

### Rust Extension

Check for available updates:

```bash
cargo update --dry-run
```

Apply updates:

```bash
cargo update
```

### MCP Server (Bun)

Check for available updates:

```bash
cd server
bun outdated
```

Apply updates:

```bash
cd server
bun update
```
