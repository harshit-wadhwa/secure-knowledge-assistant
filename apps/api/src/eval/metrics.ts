export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx] ?? 0;
}

export function mean(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export function hitAtK(ranks: number[], k: number): number {
  const eligible = ranks.filter((r) => r >= 0);
  if (eligible.length === 0) return 0;
  const hits = eligible.filter((r) => r < k).length;
  return hits / eligible.length;
}

export function mrr(ranks: number[]): number {
  const eligible = ranks.filter((r) => r >= 0);
  if (eligible.length === 0) return 0;
  const scores = eligible.map((r) => (r >= 0 ? 1 / (r + 1) : 0));
  return mean(scores);
}