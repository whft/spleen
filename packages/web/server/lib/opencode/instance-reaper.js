const IDLE_MS = Number(process.env.SPLEEN_INSTANCE_IDLE_MS) || 10 * 60_000;
const BUSY_CAP_MS = 6 * 60 * 60_000;
const SWEEP_MS = 60_000;

const keyOf = (directory) => String(directory || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

export const createInstanceActivity = ({ now = Date.now } = {}) => {
  const lastSeen = new Map();
  const busySince = new Map();
  const touch = (directory) => {
    const key = keyOf(directory);
    if (key && key !== 'global') lastSeen.set(key, now());
  };
  const noteEvent = (directory, payload) => {
    const key = keyOf(directory);
    if (!key || key === 'global') return;
    lastSeen.set(key, now());
    if (payload?.type === 'session.idle') busySince.delete(key);
    else if (payload?.type === 'session.status') {
      if (payload.properties?.status?.type === 'idle') busySince.delete(key);
      else if (!busySince.has(key)) busySince.set(key, now());
    }
  };
  const isBusy = (key) => {
    const since = busySince.get(key);
    return since !== undefined && now() - since < BUSY_CAP_MS;
  };
  return { touch, noteEvent, isBusy, lastSeen, forget: (key) => { lastSeen.delete(key); busySince.delete(key); } };
};

export const instanceActivity = createInstanceActivity();

export const createInstanceReaper = ({ activity = instanceActivity, listDirectories, evict, keep = () => [], now = Date.now, idleMs = IDLE_MS }) => {
  const sweep = async () => {
    const protectedKeys = new Set(keep().map(keyOf));
    const evicted = [];
    for (const directory of await listDirectories()) {
      const key = keyOf(directory);
      if (!key || protectedKeys.has(key) || activity.isBusy(key)) continue;
      const last = activity.lastSeen.get(key);
      if (last === undefined) {
        activity.lastSeen.set(key, now());
        continue;
      }
      if (now() - last < idleMs) continue;
      await evict(directory);
      activity.forget(key);
      evicted.push(directory);
    }
    return evicted;
  };
  let timer = null;
  return {
    sweep,
    start: () => {
      if (timer) return;
      timer = setInterval(() => { void sweep().catch((error) => console.warn('[instance-reaper] sweep failed:', error?.message || error)); }, SWEEP_MS);
      timer.unref?.();
    },
    stop: () => { if (timer) clearInterval(timer); timer = null; },
  };
};
