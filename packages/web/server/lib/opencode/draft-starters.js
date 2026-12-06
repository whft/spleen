import { isRecord, isString } from '../shared/guards.js';

export const sanitizeDraftStarters = (raw) => {
  const seenStarters = new Set();
  const starters = [];
  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const type = entry.type === 'command' || entry.type === 'skill' ? entry.type : null;
    const name = isString(entry.name) ? entry.name.trim() : '';
    if (!type || !name) continue;
    const key = `${type}:${name}`;
    if (seenStarters.has(key)) continue;
    seenStarters.add(key);
    starters.push({ type, name });
  }
  return starters;
};
