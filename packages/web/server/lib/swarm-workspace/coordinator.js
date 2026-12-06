const BEE_STATES = new Set([
  'researching',
  'coding',
  'testing',
  'reviewing',
  'messaging',
  'blocked',
  'idle',
  'complete',
]);

function normalizePathKey(rawPath) {
  return String(rawPath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/\/+$/, '')
    .toLowerCase();
}

export function createSwarmCoordinator({ now = () => Date.now() } = {}) {
  const workers = new Map();
  const tasks = new Map();
  const board = [];
  let stopped = false;

  function registerWorker({ id, name, role, worktreePath, state = 'idle' }) {
    if (!id || !name) {
      throw new Error('Worker id and name are required.');
    }
    if (!BEE_STATES.has(state)) {
      throw new Error(`Invalid bee state '${state}'.`);
    }
    const normalizedWorktree = worktreePath ? normalizePathKey(worktreePath) : null;
    if (normalizedWorktree) {
      for (const existing of workers.values()) {
        if (existing.id !== id && existing.normalizedWorktree === normalizedWorktree && existing.state !== 'complete') {
          throw new Error(`Worktree conflict: '${worktreePath}' is already owned by worker '${existing.id}'.`);
        }
      }
    }
    const worker = {
      id,
      name,
      role: role || 'worker',
      worktreePath: worktreePath || null,
      normalizedWorktree,
      state,
      updatedAt: now(),
    };
    workers.set(id, worker);
    return { ...worker };
  }

  function setWorkerState(workerId, state) {
    const worker = workers.get(workerId);
    if (!worker) throw new Error(`Unknown worker '${workerId}'.`);
    if (!BEE_STATES.has(state)) throw new Error(`Invalid bee state '${state}'.`);
    worker.state = state;
    worker.updatedAt = now();
    return { ...worker };
  }

  function wouldCreateCycle(newId, dependsOn) {
    const visited = new Set();
    const stack = [...dependsOn];
    while (stack.length > 0) {
      const current = stack.pop();
      if (current === newId) return true;
      if (visited.has(current)) continue;
      visited.add(current);
      const node = tasks.get(current);
      if (node) {
        for (const dep of node.dependsOn) {
          stack.push(dep);
        }
      }
    }
    return false;
  }

  function addTask({ id, title, dependsOn = [], assigneeId = null }) {
    if (!id || !title) throw new Error('Task id and title are required.');
    const uniqueDeps = [...new Set(dependsOn)];
    if (uniqueDeps.includes(id) || wouldCreateCycle(id, uniqueDeps)) {
      throw new Error(`Dependency cycle detected for task '${id}'.`);
    }
    const task = {
      id,
      title,
      dependsOn: uniqueDeps,
      assigneeId,
      status: 'pending',
      verifierError: null,
      updatedAt: now(),
    };
    tasks.set(id, task);
    return { ...task };
  }

  function listReadyTasks() {
    if (stopped) return [];
    const ready = [];
    for (const task of tasks.values()) {
      if (task.status !== 'pending') continue;
      const depsDone = task.dependsOn.every((depId) => tasks.get(depId)?.status === 'complete');
      if (depsDone) ready.push({ ...task });
    }
    return ready;
  }

  function completeTask(taskId) {
    const task = tasks.get(taskId);
    if (!task) throw new Error(`Unknown task '${taskId}'.`);
    task.status = 'complete';
    task.verifierError = null;
    task.updatedAt = now();
    if (task.assigneeId && workers.has(task.assigneeId)) {
      setWorkerState(task.assigneeId, 'complete');
    }
    return { ...task };
  }

  function failVerification(taskId, reason) {
    const task = tasks.get(taskId);
    if (!task) throw new Error(`Unknown task '${taskId}'.`);
    task.status = 'blocked';
    task.verifierError = reason || 'Verification failed.';
    task.updatedAt = now();
    if (task.assigneeId && workers.has(task.assigneeId)) {
      setWorkerState(task.assigneeId, 'blocked');
    }
    postMessage({
      authorId: 'verifier',
      kind: 'verification_failed',
      body: `Task '${taskId}' failed verification: ${task.verifierError}`,
    });
    return { ...task };
  }

  function postMessage({ authorId, kind = 'update', body }) {
    if (!authorId || !body) throw new Error('Board message requires authorId and body.');
    const entry = {
      id: `msg_${board.length + 1}`,
      authorId,
      kind,
      body,
      createdAt: now(),
    };
    board.push(entry);
    return { ...entry };
  }

  function stopSwarm(reason = 'operator_stop') {
    stopped = true;
    for (const worker of workers.values()) {
      if (worker.state !== 'complete') {
        worker.state = 'idle';
        worker.updatedAt = now();
      }
    }
    postMessage({ authorId: 'coordinator', kind: 'stop', body: `Swarm stopped: ${reason}` });
    return { stopped: true, reason };
  }

  function getSnapshot() {
    return {
      stopped,
      workers: Array.from(workers.values()).map((w) => ({ ...w })),
      tasks: Array.from(tasks.values()).map((t) => ({ ...t })),
      board: board.map((m) => ({ ...m })),
    };
  }

  return {
    registerWorker,
    setWorkerState,
    addTask,
    listReadyTasks,
    completeTask,
    failVerification,
    postMessage,
    stopSwarm,
    getSnapshot,
  };
}
