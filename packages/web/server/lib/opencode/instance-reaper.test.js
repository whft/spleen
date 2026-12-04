import { describe, expect, it } from 'bun:test';
import { createInstanceActivity, createInstanceReaper } from './instance-reaper.js';

const setup = (dirs, keep = []) => {
  let t = 0;
  const now = () => t;
  const activity = createInstanceActivity({ now });
  const evicted = [];
  const reaper = createInstanceReaper({
    activity, now, idleMs: 1000, keep: () => keep,
    listDirectories: async () => dirs,
    evict: async (d) => { evicted.push(d); },
  });
  return { advance: (ms) => { t += ms; }, activity, reaper, evicted };
};

describe('instance reaper', () => {
  it('evicts a directory only after it has been idle for the window', async () => {
    const { advance, reaper, evicted, activity } = setup(['C:\\a']);
    activity.touch('C:/a');
    advance(999);
    await reaper.sweep();
    expect(evicted).toEqual([]);
    advance(2);
    await reaper.sweep();
    expect(evicted).toEqual(['C:\\a']);
  });

  it('starts the timer on first sight instead of evicting unknown instances', async () => {
    const { advance, reaper, evicted } = setup(['/x']);
    await reaper.sweep();
    expect(evicted).toEqual([]);
    advance(1001);
    await reaper.sweep();
    expect(evicted).toEqual(['/x']);
  });

  it('keeps busy and kept directories', async () => {
    const { advance, reaper, evicted, activity } = setup(['/busy', '/open'], ['/open']);
    activity.noteEvent('/busy', { type: 'session.status', properties: { status: { type: 'busy' } } });
    activity.touch('/open');
    advance(5000);
    await reaper.sweep();
    expect(evicted).toEqual([]);
    activity.noteEvent('/busy', { type: 'session.idle' });
    advance(1001);
    await reaper.sweep();
    expect(evicted).toEqual(['/busy']);
  });
});
