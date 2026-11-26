const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by", "can", "could", "did", "do", "does", "for", "from", "had", "has", "have", "how", "i", "if", "in", "into", "is", "it", "its", "me", "my", "of", "on", "or", "our", "should", "so", "that", "the", "their", "them", "there", "this", "to", "using", "was", "we", "were", "what", "when", "where", "which", "who", "why", "will", "with", "would", "you", "your"
]);

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

export function splitIntoChunks(text: string): string[] {
  return text
    .split(/\n{2,}|(?<=[.!?])\s+(?=[A-Z])/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .flatMap((chunk) => {
      if (chunk.length <= 650) return [chunk];
      const sentences = chunk.match(/[^.!?]+[.!?]?/g) ?? [chunk];
      const result: string[] = [];
      let current = "";
      for (const sentence of sentences) {
        if ((current + sentence).length > 650 && current) {
          result.push(current.trim());
          current = sentence;
        } else {
          current += ` ${sentence}`;
        }
      }
      if (current.trim()) result.push(current.trim());
      return result;
    });
}

/** Lightweight BM25-style lexical retrieval over candidate-provided material. */
export function retrieveEvidence(
  corpus: string,
  query: string,
  limit = 4,
): string[] {
  const chunks = splitIntoChunks(corpus);
  if (!chunks.length) return [];

  const queryTerms = [...new Set(tokenize(query))];
  if (!queryTerms.length) return chunks.slice(0, limit);

  const tokenized = chunks.map(tokenize);
  const averageLength = tokenized.reduce((sum, row) => sum + row.length, 0) / chunks.length || 1;
  const documentFrequency = new Map<string, number>();
  for (const term of queryTerms) {
    documentFrequency.set(term, tokenized.filter((row) => row.includes(term)).length);
  }

  const scored = chunks.map((chunk, index) => {
    const terms = tokenized[index];
    const frequencies = new Map<string, number>();
    for (const term of terms) frequencies.set(term, (frequencies.get(term) ?? 0) + 1);

    let score = 0;
    for (const term of queryTerms) {
      const tf = frequencies.get(term) ?? 0;
      if (!tf) continue;
      const df = documentFrequency.get(term) ?? 0;
      const idf = Math.log(1 + (chunks.length - df + 0.5) / (df + 0.5));
      const k1 = 1.5;
      const b = 0.75;
      const denominator = tf + k1 * (1 - b + b * (terms.length / averageLength));
      score += idf * ((tf * (k1 + 1)) / denominator);
    }
    return { chunk, score };
  });

  return scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.chunk);
}
