# Jina Code Embeddings 1.5B with llama.cpp

## Model

- **Model**: [jinaai/jina-code-embeddings-1.5b-GGUF](https://huggingface.co/jinaai/jina-code-embeddings-1.5b-GGUF)
- **Base model**: Qwen2.5-Coder-1.5B
- **Dimensions**: 1536 (supports Matryoshka: 128, 256, 512, 1024, 1536)
- **Max context**: 32,768 tokens
- **Languages**: 15+ programming languages

## Available Quantizations

| Quantization | Size    | Notes                          |
|-------------|---------|--------------------------------|
| Q8_0        | 1.65 GB | Best quality-to-size ratio     |
| F16         | 3.09 GB | Full precision                 |
| IQ4_XS      | 896 MB  | Lightweight, slight quality loss |

## Start the Server

```bash
llama-server \
  --embedding \
  --hf-repo jinaai/jina-code-embeddings-1.5b-GGUF \
  --hf-file jina-code-embeddings-1.5b-Q8_0.gguf \
  --port 8080 \
  --ctx-size 8192 \
  --pooling last
```

- `--embedding` enables embedding mode
- `--pooling last` is **required** for this model (EOS token pooling)
- `--ctx-size 8192` is a good default (up to 32768 if needed, uses more RAM)
- Add `-ngl 99` to offload layers to GPU

The model is auto-downloaded on first run.

## Test

```bash
curl http://localhost:8080/v1/embeddings \
  -H "Content-Type: application/json" \
  -d '{"input": "function hello() { return \"world\"; }"}'
```

## MCP Configuration (Zed settings)

```json
{
  "embedding_server_url": "http://localhost:8080",
  "embedding_model": "jina-code-embeddings-1.5b",
  "qdrant_url": "http://localhost:6334",
  "collection_name": "code-embeddings"
}
```

## Task Prefixes

For optimal retrieval, prepend these to your input text:

| Task                        | Query Prefix                                                              | Passage Prefix             |
|-----------------------------|---------------------------------------------------------------------------|----------------------------|
| Search code by description  | `Find the most relevant code snippet given the following query:\n`        | `Candidate code snippet:\n` |
| Find similar code           | `Find an equivalent code snippet given the following code snippet:\n`     | `Candidate code snippet:\n` |
| Code to documentation       | `Find the most relevant comment given the following code snippet:\n`      | `Candidate comment:\n`      |
| Code completion             | `Find the most relevant completion given the following start of code snippet:\n` | `Candidate completion:\n` |
| Technical Q&A               | `Find the most relevant answer given the following question:\n`           | `Candidate answer:\n`       |
