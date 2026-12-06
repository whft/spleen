export function startReplayInterval(callback: () => void, intervalMs: number): () => void {
  const handle = window.setInterval(callback, intervalMs);
  return () => window.clearInterval(handle);
}
