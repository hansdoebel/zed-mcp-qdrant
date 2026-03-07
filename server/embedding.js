export async function getEmbedding(text, embeddingServerUrl, model, apiKey) {
  const headers = { "Content-Type": "application/json" };
  if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;

  const response = await fetch(`${embeddingServerUrl}/v1/embeddings`, {
    method: "POST",
    headers,
    body: JSON.stringify({ input: text, model, encoding_format: "float" }),
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    throw new Error(`Embedding request failed: ${await response.text()}`);
  }

  const data = await response.json();
  return data.data[0].embedding;
}
