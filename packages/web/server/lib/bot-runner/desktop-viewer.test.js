import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createBotRunnerService } from './service.js';
import { createBotRunnerStore } from './store.js';
import { createBotDesktopViewer } from './desktop-viewer.js';

describe('Bot Desktop watch-only viewer & exclusive input takeover', () => {
  let tempDir = null;
  let store = null;

  afterEach(() => {
    store?.close?.();
    store = null;
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  function setupRunner() {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spleen-bot-viewer-'));
    let clock = 1_700_000_000_000;
    const now = () => clock;
    store = createBotRunnerStore({ dbPath: path.join(tempDir, 'bot-runner.sqlite3') });
    const botRunner = createBotRunnerService({ store, now });
    const viewer = createBotDesktopViewer({ botRunner, now });

    const reg = botRunner.registerRunner({
      label: 'win-isolated-1',
      kind: 'isolated-desktop',
      ownerBotId: 'bot-alpha',
      allowedProjects: ['C:\\Work\\ProjectA', 'C:\\Work\\ProjectB'],
      independentOfDesktop: true,
    });
    botRunner.heartbeat({ runnerId: reg.runner.id, token: reg.token });
    const lease = botRunner.acquireLease({
      runnerId: reg.runner.id,
      botId: 'bot-alpha',
      botRevision: 1,
      sessionId: 'sess-1',
      projectPath: 'C:\\Work\\ProjectA',
    });

    return {
      botRunner,
      viewer,
      runnerId: reg.runner.id,
      leaseId: lease.leaseId,
      advance: (ms) => {
        clock += ms;
      },
    };
  }

  it('delivers watch-only frames for the leased project and denies cross-project reads', () => {
    const { viewer, runnerId, leaseId } = setupRunner();

    viewer.publishFrame({
      runnerId,
      sessionId: 'sess-1',
      leaseId,
      projectPath: 'C:\\Work\\ProjectA',
      dataBase64: 'iVBORw0KGgo=',
    });

    const ok = viewer.getLatestFrame({
      runnerId,
      sessionId: 'sess-1',
      leaseId,
      projectPath: 'C:\\Work\\ProjectA',
    });
    expect(ok.frame?.dataBase64).toBe('iVBORw0KGgo=');

    expect(() =>
      viewer.getLatestFrame({
        runnerId,
        sessionId: 'sess-1',
        leaseId,
        projectPath: 'C:\\Work\\ProjectB',
      }),
    ).toThrow();
  });

  it('clears frames immediately on pause or project switch', () => {
    const { viewer, runnerId, leaseId } = setupRunner();

    viewer.publishFrame({
      runnerId,
      sessionId: 'sess-1',
      leaseId,
      projectPath: 'C:\\Work\\ProjectA',
      dataBase64: 'FRAME_1',
    });

    viewer.pauseViewer(runnerId);
    const pausedRead = viewer.getLatestFrame({
      runnerId,
      sessionId: 'sess-1',
      leaseId,
      projectPath: 'C:\\Work\\ProjectA',
    });
    expect(pausedRead.frame).toBeNull();
    expect(pausedRead.paused).toBe(true);

    viewer.resumeViewer(runnerId);
    const afterResume = viewer.getLatestFrame({
      runnerId,
      sessionId: 'sess-1',
      leaseId,
      projectPath: 'C:\\Work\\ProjectA',
    });
    expect(afterResume.frame).toBeNull();
  });

  it('enforces exclusive expiring input takeover and revokes everything on emergency stop', () => {
    const { viewer, runnerId, leaseId, advance } = setupRunner();

    expect(() =>
      viewer.dispatchInput({
        runnerId,
        sessionId: 'sess-1',
        leaseId,
        projectPath: 'C:\\Work\\ProjectA',
        takeoverToken: 'missing',
        event: { type: 'click', x: 10, y: 10 },
      }),
    ).toThrow();

    const tk = viewer.requestTakeover({
      runnerId,
      sessionId: 'sess-1',
      leaseId,
      projectPath: 'C:\\Work\\ProjectA',
      operatorId: 'user-1',
      ttlMs: 10_000,
    });

    expect(() =>
      viewer.requestTakeover({
        runnerId,
        sessionId: 'sess-1',
        leaseId,
        projectPath: 'C:\\Work\\ProjectA',
        operatorId: 'user-2',
      }),
    ).toThrow();

    const dispatched = viewer.dispatchInput({
      runnerId,
      sessionId: 'sess-1',
      leaseId,
      projectPath: 'C:\\Work\\ProjectA',
      takeoverToken: tk.takeoverToken,
      event: { type: 'click', x: 100, y: 200 },
    });
    expect(dispatched.accepted).toBe(true);

    advance(11_000);
    expect(() =>
      viewer.dispatchInput({
        runnerId,
        sessionId: 'sess-1',
        leaseId,
        projectPath: 'C:\\Work\\ProjectA',
        takeoverToken: tk.takeoverToken,
        event: { type: 'click', x: 100, y: 200 },
      }),
    ).toThrow();

    viewer.publishFrame({
      runnerId,
      sessionId: 'sess-1',
      leaseId,
      projectPath: 'C:\\Work\\ProjectA',
      dataBase64: 'BEFORE_STOP',
    });
    viewer.emergencyStop('user_panic');
    expect(() =>
      viewer.getLatestFrame({
        runnerId,
        sessionId: 'sess-1',
        leaseId,
        projectPath: 'C:\\Work\\ProjectA',
      }),
    ).toThrow();
  });
});
