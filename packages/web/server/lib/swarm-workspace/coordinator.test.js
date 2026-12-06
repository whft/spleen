import { describe, expect, it } from 'vitest';
import { createSwarmCoordinator } from './coordinator.js';

describe('Swarm workspace coordinator', () => {
  it('enforces worktree conflict checks, DAG cycle detection, dependency unlocking, verifier failure, and stop', () => {
    const swarm = createSwarmCoordinator();

    swarm.registerWorker({
      id: 'w1',
      name: 'Research Bee',
      role: 'researcher',
      worktreePath: 'C:\\Worktrees\\slice-a',
      state: 'researching',
    });

    // Duplicate worktree path is refused
    expect(() =>
      swarm.registerWorker({
        id: 'w2',
        name: 'Conflicting Bee',
        role: 'coder',
        worktreePath: 'c:/worktrees/slice-a/',
        state: 'coding',
      }),
    ).toThrow(/Worktree conflict/);

    swarm.registerWorker({
      id: 'w2',
      name: 'Coder Bee',
      role: 'coder',
      worktreePath: 'C:\\Worktrees\\slice-b',
      state: 'coding',
    });

    swarm.addTask({ id: 't1', title: 'Inspect schema', assigneeId: 'w1' });
    swarm.addTask({ id: 't2', title: 'Implement module', dependsOn: ['t1'], assigneeId: 'w2' });

    // Cycle is refused
    expect(() => swarm.addTask({ id: 't1', title: 'Cycle', dependsOn: ['t2'] })).toThrow(/cycle/i);

    // Only t1 is ready initially
    expect(swarm.listReadyTasks().map((t) => t.id)).toEqual(['t1']);

    // Completing t1 unlocks t2
    swarm.completeTask('t1');
    expect(swarm.listReadyTasks().map((t) => t.id)).toEqual(['t2']);

    // Verifier failure marks task & worker blocked and posts to board
    swarm.failVerification('t2', 'Unit test failed');
    const snapAfterFail = swarm.getSnapshot();
    expect(snapAfterFail.tasks.find((t) => t.id === 't2')?.status).toBe('blocked');
    expect(snapAfterFail.workers.find((w) => w.id === 'w2')?.state).toBe('blocked');
    expect(snapAfterFail.board.some((m) => m.kind === 'verification_failed')).toBe(true);

    // Stop transitions active workers to idle and halts ready tasks
    swarm.stopSwarm('user_cancelled');
    const snapAfterStop = swarm.getSnapshot();
    expect(snapAfterStop.stopped).toBe(true);
    expect(snapAfterStop.workers.find((w) => w.id === 'w2')?.state).toBe('idle');
    expect(swarm.listReadyTasks()).toEqual([]);
  });
});
