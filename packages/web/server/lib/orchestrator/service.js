import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { asNonEmptyString } from '../shared/guards.js';

export const createOrchestratorService = ({
  dbPath,
  instructionResolver = null,
  hostedRouter = null,
  quotaEngine = null,
  now = Date.now,
} = {}) => {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS orchestrator_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      enabled INTEGER NOT NULL DEFAULT 0,
      planner_model_id TEXT,
      executor_model_id TEXT,
      require_plan_approval INTEGER NOT NULL DEFAULT 1,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS orchestrator_runs (
      run_id TEXT PRIMARY KEY,
      session_id TEXT,
      directory TEXT NOT NULL,
      goal TEXT NOT NULL,
      planner_model_id TEXT,
      executor_model_id TEXT,
      planner_snapshot_id TEXT,
      executor_snapshot_id TEXT,
      status TEXT NOT NULL,
      steps_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  db.prepare(`
    INSERT OR IGNORE INTO orchestrator_config (id, enabled, planner_model_id, executor_model_id, require_plan_approval, updated_at)
    VALUES (1, 0, 'kilo::kilo-auto/free', 'kilo::kilo-auto/free', 1, ?)
  `).run(now());

  const getConfig = () => {
    const row = db.prepare('SELECT * FROM orchestrator_config WHERE id = 1').get();
    return {
      enabled: Boolean(row?.enabled),
      plannerModelId: row?.planner_model_id || 'kilo::kilo-auto/free',
      executorModelId: row?.executor_model_id || 'kilo::kilo-auto/free',
      requirePlanApproval: Boolean(row?.require_plan_approval),
      updatedAt: row?.updated_at || now(),
    };
  };

  const updateConfig = (patch = {}) => {
    const cur = getConfig();
    const ts = now();
    db.prepare(`
      UPDATE orchestrator_config
      SET enabled = ?, planner_model_id = ?, executor_model_id = ?, require_plan_approval = ?, updated_at = ?
      WHERE id = 1
    `).run(
      patch.enabled !== undefined ? (patch.enabled ? 1 : 0) : (cur.enabled ? 1 : 0),
      asNonEmptyString(patch.plannerModelId) || cur.plannerModelId,
      asNonEmptyString(patch.executorModelId) || cur.executorModelId,
      patch.requirePlanApproval !== undefined ? (patch.requirePlanApproval ? 1 : 0) : (cur.requirePlanApproval ? 1 : 0),
      ts,
    );
    return getConfig();
  };

  const mapRow = (row) => (row ? {
    runId: row.run_id,
    sessionId: row.session_id,
    directory: row.directory,
    goal: row.goal,
    plannerModelId: row.planner_model_id,
    executorModelId: row.executor_model_id,
    plannerSnapshotId: row.planner_snapshot_id,
    executorSnapshotId: row.executor_snapshot_id,
    status: row.status,
    steps: JSON.parse(row.steps_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  } : null);

  const createPlanRun = ({
    goal,
    sessionId = null,
    directory = process.cwd(),
    plannerModelId = null,
    executorModelId = null,
    steps = null,
    requireApproval = null,
  }) => {
    const cleanGoal = asNonEmptyString(goal);
    if (!cleanGoal) throw new Error('Goal is required for Planner/Executor run');
    const cfg = getConfig();
    const pModel = asNonEmptyString(plannerModelId) || cfg.plannerModelId;
    const eModel = asNonEmptyString(executorModelId) || cfg.executorModelId;

    const plannerRoute = hostedRouter ? hostedRouter.resolveRoute({ requestedModelId: pModel, consumer: 'planner' }) : null;
    if (plannerRoute && plannerRoute.reservationId && quotaEngine) {
      quotaEngine.reconcileReservation(plannerRoute.reservationId, { actualAmount: 1 });
    }

    const pSnap = instructionResolver
      ? instructionResolver.recordSnapshot({ workspaceDir: directory, providerId: pModel.split('::')[0], modelId: pModel, role: 'planner' })
      : null;
    const eSnap = instructionResolver
      ? instructionResolver.recordSnapshot({ workspaceDir: directory, providerId: eModel.split('::')[0], modelId: eModel, role: 'executor' })
      : null;

    const normalizedSteps = Array.isArray(steps) && steps.length > 0
      ? steps.map((s, idx) => ({
        stepId: `step_${idx + 1}`,
        title: String(s.title || `Task ${idx + 1}`),
        packet: String(s.packet || s.title || ''),
        acceptance: String(s.acceptance || 'Passes verification'),
        status: 'pending',
        result: null,
      }))
      : [
        { stepId: 'step_1', title: 'Inspect target modules & constraints', packet: `Locate relevant code for: ${cleanGoal}`, acceptance: 'Exact files and interfaces identified', status: 'pending', result: null },
        { stepId: 'step_2', title: 'Implement bounded changes', packet: `Apply minimal changes to satisfy: ${cleanGoal}`, acceptance: 'Code compiles and adheres to repository standards', status: 'pending', result: null },
        { stepId: 'step_3', title: 'Verify with targeted tests & review', packet: `Run tests and review diffs for: ${cleanGoal}`, acceptance: 'Targeted tests pass with zero regressions', status: 'pending', result: null },
      ];

    const needsApproval = requireApproval !== null ? Boolean(requireApproval) : cfg.requirePlanApproval;
    const status = needsApproval ? 'awaiting_approval' : 'executing';
    const runId = `orch_${crypto.randomBytes(6).toString('hex')}`;
    const ts = now();

    db.prepare(`
      INSERT INTO orchestrator_runs (
        run_id, session_id, directory, goal, planner_model_id, executor_model_id,
        planner_snapshot_id, executor_snapshot_id, status, steps_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      runId, sessionId, directory, cleanGoal, pModel, eModel,
      pSnap?.snapshotId || null, eSnap?.snapshotId || null, status,
      JSON.stringify(normalizedSteps), ts, ts,
    );
    return mapRow(db.prepare('SELECT * FROM orchestrator_runs WHERE run_id = ?').get(runId));
  };

  const approvePlan = (runId) => {
    const run = mapRow(db.prepare('SELECT * FROM orchestrator_runs WHERE run_id = ?').get(runId));
    if (!run) throw new Error(`Orchestrator run "${runId}" not found`);
    if (run.status !== 'awaiting_approval') {
      throw new Error(`Run "${runId}" is not awaiting approval (status=${run.status})`);
    }
    const ts = now();
    db.prepare('UPDATE orchestrator_runs SET status = ?, updated_at = ? WHERE run_id = ?').run('executing', ts, runId);
    return mapRow(db.prepare('SELECT * FROM orchestrator_runs WHERE run_id = ?').get(runId));
  };

  const recordStepResult = ({ runId, stepId, status, result = null }) => {
    const run = mapRow(db.prepare('SELECT * FROM orchestrator_runs WHERE run_id = ?').get(runId));
    if (!run) throw new Error(`Orchestrator run "${runId}" not found`);
    if (run.status === 'cancelled') throw new Error(`Run "${runId}" is cancelled`);

    const executorRoute = hostedRouter ? hostedRouter.resolveRoute({ requestedModelId: run.executorModelId, consumer: 'executor' }) : null;
    if (executorRoute && executorRoute.reservationId && quotaEngine) {
      quotaEngine.reconcileReservation(executorRoute.reservationId, { actualAmount: 1 });
    }

    const steps = run.steps.map((s) => (s.stepId === stepId ? { ...s, status, result } : s));
    const allDone = steps.every((s) => s.status === 'completed');
    const anyFailed = steps.some((s) => s.status === 'failed');
    const nextStatus = allDone ? 'completed' : anyFailed ? 'failed' : 'executing';
    const ts = now();
    db.prepare('UPDATE orchestrator_runs SET status = ?, steps_json = ?, updated_at = ? WHERE run_id = ?')
      .run(nextStatus, JSON.stringify(steps), ts, runId);
    return mapRow(db.prepare('SELECT * FROM orchestrator_runs WHERE run_id = ?').get(runId));
  };

  const cancelRun = (runId) => {
    const ts = now();
    db.prepare('UPDATE orchestrator_runs SET status = ?, updated_at = ? WHERE run_id = ?').run('cancelled', ts, runId);
    return mapRow(db.prepare('SELECT * FROM orchestrator_runs WHERE run_id = ?').get(runId));
  };

  const listRuns = (limit = 20) => db.prepare('SELECT * FROM orchestrator_runs ORDER BY updated_at DESC LIMIT ?')
    .all(Math.max(1, Math.min(100, Number(limit) || 20)))
    .map(mapRow);

  return {
    getConfig,
    updateConfig,
    createPlanRun,
    approvePlan,
    recordStepResult,
    cancelRun,
    listRuns,
    getRun: (runId) => mapRow(db.prepare('SELECT * FROM orchestrator_runs WHERE run_id = ?').get(runId)),
    close: () => db.close(),
  };
};
