export function startInterval(intervalMs: number, onTick: () => void): () => void {
  const id = globalThis.setInterval(onTick, intervalMs);
  return () => globalThis.clearInterval(id);
}
