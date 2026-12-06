export const sanitizeDraftStarters = (raw) => {
  const seenStarters = new Set();
  const starters = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const type = entry.type === 'command' || entry.type === 'skill' ? entry.type : null;
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    if (!type || !name) continue;
    const key = `${type}:${name}`;
    if (seenStarters.has(key)) continue;
    seenStarters.add(key);
    starters.push({ type, name });
  }
  return starters;
};
