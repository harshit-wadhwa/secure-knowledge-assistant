export function l2Normalize(vec: number[]): number[] {
  let sum = 0;
  for (const v of vec) sum += v * v;
  const norm = Math.sqrt(sum) || 1;
  return vec.map((v) => v / norm);
}

export function assertDim(vec: number[], dim: number): void {
  if (vec.length !== dim) {
    throw new Error(`Embedding dimension mismatch: expected ${dim}, got ${vec.length}`);
  }
}