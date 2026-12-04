import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';

const apiFetch = (path: string, init?: RequestInit) => runtimeFetch(getRuntimeUrlResolver().api(path), init);

export type ComputerUseActionEntry = {
  actionId: string;
  actionKind: string;
  intent?: string | null;
  riskClass: string;
  status: string;
  errorCode?: string | null;
  createdAt: number;
};

export type ComputerUseStatus = {
  available: boolean;
  generation: number;
  emergencyStopped: boolean;
  emergencyStopReason?: string | null;
  takeover: { active: boolean; by?: string | null; since?: number | null; reason?: string | null };
  lease: { ownerSessionId: string; objectiveId?: string | null; leaseUntil: number; generation: number } | null;
  permissions: Array<{ scopeKey: string; permission: string; decision: string; updatedAt: number }>;
  recentActions: ComputerUseActionEntry[];
  environments: Array<{ id: string; available: boolean; semanticLayer: string }>;
};

export type ComputerObservation = {
  observationId: string;
  environmentId: string;
  capturedAt: number;
  originalSize: { width: number; height: number };
  transmittedSize: { width: number; height: number };
  scaleMapping: { scaleX: number; scaleY: number; dpi?: number; dpiScale?: number };
  foregroundWindow?: { hwnd?: number; title?: string } | null;
  imageBase64?: string | null;
  mimeType?: string;
};

export type ComputerUiaNode = {
  ref: string;
  depth: number;
  name: string;
  automationId: string;
  controlType: string;
  enabled: boolean;
  patterns: string[];
  value?: string | null;
};

const readJson = async <T,>(response: Response): Promise<T> => {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const rawError = payload?.error;
    const errMessage = rawError ? String(rawError).trim() : `Request failed (${response.status})`;
    throw new Error(errMessage || `Request failed (${response.status})`);
  }
  return payload;
};

type ComputerUseRequest = Record<string, string | number | boolean | undefined>;

const postJson = async <T,>(path: string, body: ComputerUseRequest): Promise<T> => (
  readJson<T>(await apiFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }))
);

export const computerUseApi = {
  getStatus: async (): Promise<ComputerUseStatus> => (
    readJson<ComputerUseStatus>(await apiFetch('/api/computer-use/status'))
  ),
  takeOver: (reason = 'User took control'): Promise<{ active: boolean }> => (
    postJson('/api/computer-use/takeover', { reason })
  ),
  returnControl: (): Promise<{ ok: boolean }> => postJson('/api/computer-use/return-control', {}),
  emergencyStop: (reason = 'Emergency stop via UI'): Promise<{ ok: boolean }> => (
    postJson('/api/computer-use/emergency-stop', { reason })
  ),
  observe: (payload: { includeImage?: boolean; maxWidth?: number } = {}): Promise<ComputerObservation> => (
    postJson('/api/computer-use/observe', payload)
  ),
  inspectAccessibility: (payload: { hwnd?: number; maxDepth?: number; maxNodes?: number } = {}): Promise<{ ok: boolean; nodeCount: number; nodes: ComputerUiaNode[] }> => (
    postJson('/api/computer-use/accessibility', payload)
  ),
  setPermission: (permission: string, decision: 'allow' | 'deny', scopeKey = 'global'): Promise<{ scopeKey: string; permission: string; decision: string }> => (
    postJson('/api/computer-use/permissions', { scopeKey, permission, decision })
  ),
};
