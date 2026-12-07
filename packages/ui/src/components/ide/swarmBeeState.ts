import type { BeeSpriteState } from '@/components/swarm/PixelBeeSprite';
import type { SwarmMemberRecord } from '@/hooks/useSwarmWorkspace';

export function memberBeeState(member: {
  role: SwarmMemberRecord['role'] | string;
  status: SwarmMemberRecord['status'] | string;
  latestActivity?: string | null;
}): BeeSpriteState {
  if (member.status === 'verified') return 'complete';
  if (member.status === 'failed' || member.status === 'killed' || member.status === 'paused') return 'blocked';
  if (member.status === 'standing_by') return 'idle';
  if (member.status === 'verifying') return 'testing';
  if (member.role === 'verifier') return 'reviewing';
  if (member.role === 'coordinator' || member.role === 'monitor') return 'messaging';
  const activity = (member.latestActivity ?? '').toLowerCase();
  if (/\b(search|read|inspect|research|scan|audit)\b/.test(activity)) return 'researching';
  return 'coding';
}

export function formatSwarmHandle(handle: string): string {
  const clean = handle.trim();
  return clean.startsWith('@') ? clean : `@${clean}`;
}
