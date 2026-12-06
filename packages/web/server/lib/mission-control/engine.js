const DEFAULT_STAGES = ['plan', 'build', 'review'];
const MAX_ALLOWED_STEPS = 50;

export function createMissionControlEngine({ now = () => Date.now() } = {}) {
  const runs = new Map();
  const artifacts = [];
  const inbox = new Map();
  let seq = 0;

  const nextId = (prefix) => `${prefix}_${++seq}`;

  function startRun({ id, title, projectPath, maxSteps = 12, stages = DEFAULT_STAGES }) {
    if (!title || !String(title).trim()) {
      throw new Error('Workflow run title is required.');
    }
    const runId = id || nextId('run');
    if (runs.has(runId)) {
      throw new Error(`Workflow run '${runId}' already exists.`);
    }
    const boundedMaxSteps = Math.max(1, Math.min(Number(maxSteps) || 12, MAX_ALLOWED_STEPS));
    const stageList = Array.isArray(stages) && stages.length > 0 ? [...stages] : [...DEFAULT_STAGES];
    const createdAt = now();
    const run = {
      id: runId,
      title: String(title).trim(),
      projectPath: projectPath || null,
      stages: stageList,
      stageIndex: 0,
      currentStage: stageList[0],
      status: 'running',
      stepsUsed: 0,
      maxSteps: boundedMaxSteps,
      stopReason: null,
      history: [],
      createdAt,
      updatedAt: createdAt,
    };
    runs.set(runId, run);
    return cloneRun(run);
  }

  function advanceStage(runId, { summary = '', artifact = null } = {}) {
    const run = runs.get(runId);
    if (!run) throw new Error(`Unknown workflow run '${runId}'.`);
    if (run.status !== 'running') {
      throw new Error(`Cannot advance run '${runId}' while status is '${run.status}'.`);
    }

    if (run.stepsUsed + 1 > run.maxSteps) {
      run.status = 'budget_exceeded';
      run.updatedAt = now();
      const itemId = nextId('inbox');
      inbox.set(itemId, {
        id: itemId,
        runId,
        kind: 'budget_exceeded',
        title: `Step budget reached (${run.maxSteps})`,
        details: `Run '${run.title}' paused at stage '${run.currentStage}'.`,
        status: 'pending',
        createdAt: now(),
      });
      return cloneRun(run);
    }

    run.stepsUsed += 1;
    const completedStage = run.currentStage;
    let linkedArtifactId = null;

    if (artifact) {
      const art = {
        id: nextId('art'),
        runId,
        stage: completedStage,
        kind: artifact.kind || 'report',
        title: artifact.title || `${completedStage} output`,
        content: artifact.content || '',
        createdAt: now(),
      };
      artifacts.push(art);
      linkedArtifactId = art.id;
    }

    run.history.push({
      stage: completedStage,
      summary,
      artifactId: linkedArtifactId,
      completedAt: now(),
    });

    if (run.stageIndex + 1 >= run.stages.length) {
      run.status = 'complete';
      run.currentStage = 'complete';
    } else {
      run.stageIndex += 1;
      run.currentStage = run.stages[run.stageIndex];
    }
    run.updatedAt = now();
    return cloneRun(run);
  }

  function requestApproval(runId, { title, details = '' }) {
    const run = runs.get(runId);
    if (!run) throw new Error(`Unknown workflow run '${runId}'.`);
    if (run.status !== 'running') {
      throw new Error(`Cannot request approval while run status is '${run.status}'.`);
    }
    run.status = 'awaiting_approval';
    run.updatedAt = now();
    const item = {
      id: nextId('inbox'),
      runId,
      kind: 'approval',
      title: title || `Approve stage '${run.currentStage}'`,
      details,
      status: 'pending',
      createdAt: now(),
    };
    inbox.set(item.id, item);
    return { ...item };
  }

  function resolveInboxItem(itemId, { decision, note = '' }) {
    const item = inbox.get(itemId);
    if (!item) throw new Error(`Unknown inbox item '${itemId}'.`);
    if (item.status !== 'pending') {
      throw new Error(`Inbox item '${itemId}' is already '${item.status}'.`);
    }
    if (decision !== 'approve' && decision !== 'reject') {
      throw new Error("Decision must be 'approve' or 'reject'.");
    }
    item.status = decision === 'approve' ? 'approved' : 'rejected';
    item.note = note;
    item.resolvedAt = now();

    const run = runs.get(item.runId);
    if (run && run.status === 'awaiting_approval') {
      run.status = decision === 'approve' ? 'running' : 'stopped';
      if (decision === 'reject') {
        run.stopReason = note || 'approval_rejected';
      }
      run.updatedAt = now();
    }
    return { ...item };
  }

  function stopRun(runId, reason = 'operator_stop') {
    const run = runs.get(runId);
    if (!run) throw new Error(`Unknown workflow run '${runId}'.`);
    run.status = 'stopped';
    run.stopReason = reason;
    run.updatedAt = now();
    for (const item of inbox.values()) {
      if (item.runId === runId && item.status === 'pending') {
        item.status = 'cancelled';
        item.resolvedAt = now();
      }
    }
    return cloneRun(run);
  }

  function getRunStatus(runId) {
    const run = runs.get(runId);
    return run ? cloneRun(run) : null;
  }

  function listRuns() {
    return Array.from(runs.values()).map((r) => cloneRun(r));
  }

  function listInbox({ onlyPending = false } = {}) {
    const items = Array.from(inbox.values());
    return (onlyPending ? items.filter((i) => i.status === 'pending') : items).map((i) => ({ ...i }));
  }

  function listArtifacts(runId) {
    return artifacts
      .filter((a) => (!runId ? true : a.runId === runId))
      .map((a) => ({ ...a }));
  }

  return {
    startRun,
    advanceStage,
    requestApproval,
    resolveInboxItem,
    stopRun,
    getRunStatus,
    listRuns,
    listInbox,
    listArtifacts,
  };
}

function cloneRun(run) {
  return {
    ...run,
    stages: [...run.stages],
    history: run.history.map((h) => ({ ...h })),
  };
}
