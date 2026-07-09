import crypto from "crypto";
import { env } from "../config/env";

type GeminiEmbeddingResponse = {
  embedding?: { values?: number[] };
  embeddings?: Array<{ values?: number[] }>;
  error?: { message?: string };
};

export class EmbeddingService {
  async embed(text: string): Promise<number[]> {
    const apiKey = env.GEMINI_API_KEY ?? env.LLM_API_KEY;
    if (apiKey) {
      const response = await fetch(
        `${env.GEMINI_API_BASE_URL}/models/${env.GEMINI_EMBEDDING_MODEL}:embedContent`,
        {
          method: "POST",
          headers: {
            "x-goog-api-key": apiKey,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            content: {
              parts: [{ text }]
            },
            output_dimensionality: env.GEMINI_EMBEDDING_DIMENSIONS
          })
        }
      );

      const data = (await response.json().catch(() => ({}))) as GeminiEmbeddingResponse;
      if (!response.ok) {
        throw new Error(`Gemini embedding failed: ${response.status} ${data.error?.message ?? ""}`.trim());
      }

      return data.embedding?.values ?? data.embeddings?.[0]?.values ?? this.fallbackEmbed(text);
    }

    return this.fallbackEmbed(text);
  }

  cosineSimilarity(a: number[], b: number[]) {
    const size = Math.min(a.length, b.length);
    let dot = 0;
    let normA = 0;
    let normB = 0;

    for (let index = 0; index < size; index += 1) {
      dot += a[index] * b[index];
      normA += a[index] * a[index];
      normB += b[index] * b[index];
    }

    if (normA === 0 || normB === 0) return 0;
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  private fallbackEmbed(text: string) {
    const vector = Array.from({ length: env.GEMINI_EMBEDDING_DIMENSIONS }, () => 0);
    const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [text];

    for (const word of words) {
      const digest = crypto.createHash("sha256").update(word).digest();
      for (let index = 0; index < vector.length; index += 1) {
        vector[index] += (digest[index % digest.length] - 128) / 128;
      }
    }

    return vector.map((value) => Number((value / words.length).toFixed(6)));
  }
}

export const embeddingService = new EmbeddingService();