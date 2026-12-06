import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createSwarmEngine } from './index.js';
import { createInstructionResolver } from '../instructions/index.js';

const tempDirs = [];
const makeTempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spleen-swarm-test-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('Persistent Event-Sourced Swarm Engine, Ownership, Verifier & Deterministic Replay', () => {
  it('creates Coordinator + Workers + auto Verifier + dormant Monitor, enforces write ownership, handles verification rejection/approval, and replays deterministically', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'AGENTS.md'), 'SWARM_WORKSPACE_RULE');
    const resolver = createInstructionResolver({ dbPath: path.join(dir, 'instr.sqlite3'), homeDir: dir });
    const engine = createSwarmEngine({
      dbPath: path.join(dir, 'swarm.sqlite3'),
      instructionResolver: resolver,
    });

    const swarm = engine.createSwarm({
      title: 'Rebuild Provider & Quota',
      goal: 'Implement provider registry and quota engine with full tests',
      verificationCriteria: ['All unit tests pass', 'Zero paid fallbacks'],
      directory: dir,
      workers: [
        { handle: '@providers', groupName: 'Providers', objective: 'Build provider registry', ownedPaths: ['src/providers/**'], forbiddenPaths: ['src/quota/**'] },
        { handle: '@quota', groupName: 'Quota', objective: 'Build quota engine', ownedPaths: ['src/quota/**'], forbiddenPaths: ['src/providers/**'], dependencies: ['@providers'] },
      ],
    });

    expect(swarm.members.some((m) => m.handle === '@coordinator')).toBe(true);
    expect(swarm.members.some((m) => m.handle === '@verifier' && m.status === 'standing_by')).toBe(true);
    expect(swarm.members.some((m) => m.handle === '@monitor' && m.status === 'standing_by')).toBe(true);
    expect(swarm.members.find((m) => m.handle === '@providers')?.instructionSnapshotId).toMatch(/^isnap_/);

    expect(engine.validateWorkerWrite({ swarmId: swarm.swarmId, memberId: 'coordinator', targetPath: 'src/providers/a.js' }).allowed).toBe(false);
    expect(engine.validateWorkerWrite({ swarmId: swarm.swarmId, memberId: 'providers', targetPath: 'src/providers/a.js' }).allowed).toBe(true);
    expect(engine.validateWorkerWrite({ swarmId: swarm.swarmId, memberId: 'providers', targetPath: 'src/quota/b.js' }).allowed).toBe(false);
    expect(engine.validateWorkerWrite({ swarmId: swarm.swarmId, memberId: 'providers', targetPath: '../../etc/passwd' }).allowed).toBe(false);

    const monitorReport = engine.runDeterministicMonitorCheck(swarm.swarmId);
    expect(monitorReport.inferenceInvoked).toBe(false);

    const afterMention = engine.postToBoard({
      swarmId: swarm.swarmId,
      actorId: 'providers',
      message: '@verifier Ready for review on provider registry.',
      diffSummary: '+120 -5 src/providers/registry.js',
    });
    expect(afterMention.members.find((m) => m.handle === '@verifier')?.status).toBe('active');
    expect(afterMention.recentArcs.some((a) => a.fromHandle === '@providers' && a.toHandle === '@verifier')).toBe(true);

    const seqBeforeVerify = afterMention.currentSequence;

    const afterReject = engine.recordVerification({
      swarmId: swarm.swarmId,
      workerId: 'providers',
      approved: false,
      findings: 'Missing stale-cache test case',
    });
    expect(afterReject.members.find((m) => m.handle === '@providers')?.status).toBe('active');

    const afterApproveProviders = engine.recordVerification({
      swarmId: swarm.swarmId,
      workerId: 'providers',
      approved: true,
      findings: 'All provider tests pass',
    });
    expect(afterApproveProviders.members.find((m) => m.handle === '@providers')?.status).toBe('retired');
    expect(afterApproveProviders.unresolvedDependencies.length).toBe(0);

    expect(() => engine.transitionMember({
      swarmId: swarm.swarmId,
      memberId: 'providers',
      toStatus: 'active',
    })).toThrow();

    const replayBefore = engine.replayAt(swarm.swarmId, seqBeforeVerify);
    expect(replayBefore.isReplay).toBe(true);
    expect(replayBefore.members.find((m) => m.handle === '@providers')?.status).toBe('active');
    expect(replayBefore.unresolvedDependencies.length).toBe(1);

    const stillLive = engine.getSwarm(swarm.swarmId);
    expect(stillLive.isReplay).toBe(false);
    expect(stillLive.members.find((m) => m.handle === '@providers')?.status).toBe('retired');

    engine.close();
    resolver.close();
  });

  it('handles tool approvals, private steering, and cancellation cleanly across restart', () => {
    const dir = makeTempDir();
    const dbPath = path.join(dir, 'swarm-rec.sqlite3');
    const engine1 = createSwarmEngine({ dbPath });
    const swarm = engine1.createSwarm({ title: 'Recovery Test', goal: 'Test approvals & cancel', directory: dir });

    const { approvalId, swarm: withApr } = engine1.requestToolApproval({
      swarmId: swarm.swarmId,
      memberId: 'core',
      operation: 'shell:bun test',
      summary: 'Run unit tests',
    });
    expect(withApr.openApprovals).toHaveLength(1);
    expect(withApr.members.find((m) => m.memberId === 'core')?.status).toBe('paused');

    const resolved = engine1.resolveToolApproval({ swarmId: swarm.swarmId, approvalId, approved: true });
    expect(resolved.openApprovals).toHaveLength(0);
    expect(resolved.members.find((m) => m.memberId === 'core')?.status).toBe('active');

    const steered = engine1.steerWorkerPrivately({ swarmId: swarm.swarmId, workerId: 'core', message: 'Focus on edge cases first' });
    expect(steered.privateSteerings).toHaveLength(1);
    expect(steered.boardPosts.some((p) => p.message.includes('Focus on edge cases'))).toBe(false);

    const cancelled = engine1.cancelSwarm(swarm.swarmId, 'User cancelled');
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.members.every((m) => m.status === 'killed')).toBe(true);
    engine1.close();

    const engine2 = createSwarmEngine({ dbPath });
    const restored = engine2.getSwarm(swarm.swarmId);
    expect(restored.status).toBe('cancelled');
    expect(restored.members.every((m) => m.status === 'killed')).toBe(true);
    engine2.close();
  });
});
