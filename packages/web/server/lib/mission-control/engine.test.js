import { describe, expect, it } from 'vitest';
import { createMissionControlEngine } from './engine.js';

describe('Mission Control bounded workflows', () => {
  it('runs plan -> build -> review with run-linked artifacts and Agent Inbox approval', () => {
    const mc = createMissionControlEngine();
    const run = mc.startRun({ title: 'Ship gateway settings', projectPath: 'C:\\Work\\Spleen', maxSteps: 5 });
    expect(run.currentStage).toBe('plan');

    const afterPlan = mc.advanceStage(run.id, {
      summary: 'Drafted plan',
      artifact: { kind: 'plan', title: 'Implementation Plan', content: '# Plan' },
    });
    expect(afterPlan.currentStage).toBe('build');

    const approval = mc.requestApproval(run.id, { title: 'Approve build step' });
    expect(mc.getRunStatus(run.id)?.status).toBe('awaiting_approval');
    expect(() => mc.advanceStage(run.id)).toThrow(/awaiting_approval/);

    mc.resolveInboxItem(approval.id, { decision: 'approve' });
    expect(mc.getRunStatus(run.id)?.status).toBe('running');

    const afterBuild = mc.advanceStage(run.id, { summary: 'Built module' });
    expect(afterBuild.currentStage).toBe('review');

    const afterReview = mc.advanceStage(run.id, {
      summary: 'Verified checks',
      artifact: { kind: 'verification', title: 'Test Receipt', content: 'All green' },
    });
    expect(afterReview.status).toBe('complete');
    expect(mc.listArtifacts(run.id).length).toBe(2);
  });

  it('enforces step budgets and cancels pending approvals on stopRun', () => {
    const mc = createMissionControlEngine();
    const r1 = mc.startRun({ title: 'Tight budget', maxSteps: 1 });
    mc.advanceStage(r1.id, { summary: 'Step 1' });
    const paused = mc.advanceStage(r1.id, { summary: 'Step 2 exceeds budget' });
    expect(paused.status).toBe('budget_exceeded');
    expect(mc.listInbox({ onlyPending: true }).some((i) => i.kind === 'budget_exceeded')).toBe(true);

    const r2 = mc.startRun({ title: 'Stoppable run' });
    mc.requestApproval(r2.id, { title: 'Waiting' });
    const stopped = mc.stopRun(r2.id, 'user_stop');
    expect(stopped.status).toBe('stopped');
    expect(mc.listInbox({ onlyPending: true }).some((i) => i.runId === r2.id)).toBe(false);
  });
});
