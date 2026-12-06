import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createOrchestratorService } from './index.js';
import { createInstructionResolver } from '../instructions/index.js';
import { createHostedPlatform } from '../hosted-platform/index.js';

const tempDirs = [];
const makeTempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spleen-orch-test-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('Planner/Executor Orchestrator Mode', () => {
  it('supports independent Planner/Executor models, /plan approval gate, per-role snapshots, and bounded step execution', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'AGENTS.md'), 'ORCH_RULE');
    const platform = createHostedPlatform({ dataDir: dir, env: {} });
    const resolver = createInstructionResolver({ dbPath: path.join(dir, 'instr.sqlite3'), homeDir: dir });
    const orch = createOrchestratorService({
      dbPath: path.join(dir, 'orch.sqlite3'),
      instructionResolver: resolver,
      hostedRouter: platform.router,
      quotaEngine: platform.quotaEngine,
    });

    orch.updateConfig({
      enabled: true,
      plannerModelId: 'kilo::nvidia/nemotron-3.5-lightning:free',
      executorModelId: 'kilo::kilo-auto/free',
      requirePlanApproval: true,
    });

    const run = orch.createPlanRun({ goal: 'Add rate limit banner', directory: dir });
    expect(run.status).toBe('awaiting_approval');
    expect(run.plannerModelId).toBe('kilo::nvidia/nemotron-3.5-lightning:free');
    expect(run.executorModelId).toBe('kilo::kilo-auto/free');
    expect(run.plannerSnapshotId).toMatch(/^isnap_/);
    expect(run.executorSnapshotId).toMatch(/^isnap_/);
    expect(run.steps).toHaveLength(3);

    const approved = orch.approvePlan(run.runId);
    expect(approved.status).toBe('executing');

    orch.recordStepResult({ runId: run.runId, stepId: 'step_1', status: 'completed', result: 'Found banner component' });
    orch.recordStepResult({ runId: run.runId, stepId: 'step_2', status: 'completed', result: 'Updated banner' });
    const done = orch.recordStepResult({ runId: run.runId, stepId: 'step_3', status: 'completed', result: 'Tests green' });
    expect(done.status).toBe('completed');

    orch.close();
    resolver.close();
    platform.close();
  });
});
