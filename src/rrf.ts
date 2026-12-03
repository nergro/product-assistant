/**
 * Reciprocal rank fusion: merges several ranked lists of ids into one.
 *
 * Each list gives an id 1 / (k + rank) points (rank starts at 1), and the points are summed.
 * Only ranks are used, never the original scores – which is the point: cosine similarity and
 * keyword-match scores are on different scales and can't be added together directly.
 * k = 60 is the value from the original RRF paper; it keeps a single #1 rank from dominating.
 */
export function reciprocalRankFusion(rankings: string[][], k = 60): { id: string; score: number }[] {
  const scores = new Map<string, number>();
  for (const ranking of rankings) {
    ranking.forEach((id, index) => {
      scores.set(id, (scores.get(id) ?? 0) + 1 / (k + index + 1));
    });
  }
  return [...scores].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);
}
