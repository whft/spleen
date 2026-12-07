export interface InstructionDiagnostic {
  severity: 'error' | 'warning';
  code: 'layer-conflict' | 'undefined-variable' | 'budget-warning' | 'duplicate-heading';
  message: string;
}

const KNOWN_VARIABLES = new Set([
  'workspaceDir',
  'projectName',
  'branch',
  'modelId',
  'providerId',
  'role',
  'date',
]);

export function lintInstructions(input: {
  editorContent: string;
  effectiveText: string;
  conflicts?: Array<{ layer: string; winnerPath: string; supersededPaths: string[] }>;
  tokenEstimate?: number;
  contextBudgetWarning?: string | null;
}): InstructionDiagnostic[] {
  const diagnostics: InstructionDiagnostic[] = [];

  for (const conflict of input.conflicts ?? []) {
    diagnostics.push({
      severity: 'warning',
      code: 'layer-conflict',
      message: `Layer "${conflict.layer}" overrides ${conflict.supersededPaths.length} lower-priority file(s) with ${conflict.winnerPath}`,
    });
  }

  const varMatches = input.editorContent.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g);
  const seenUnknown = new Set<string>();
  for (const match of varMatches) {
    const varName = match[1];
    if (varName && !KNOWN_VARIABLES.has(varName) && !seenUnknown.has(varName)) {
      seenUnknown.add(varName);
      diagnostics.push({
        severity: 'error',
        code: 'undefined-variable',
        message: `Undefined template variable "{{${varName}}}"`,
      });
    }
  }

  const headingCounts = new Map<string, number>();
  for (const line of input.effectiveText.split(/\r?\n/)) {
    const m = /^#{1,3}\s+(.+)$/.exec(line.trim());
    if (!m) continue;
    const heading = m[1].trim().toLowerCase();
    headingCounts.set(heading, (headingCounts.get(heading) ?? 0) + 1);
  }
  for (const [heading, count] of headingCounts) {
    if (count > 1) {
      diagnostics.push({
        severity: 'warning',
        code: 'duplicate-heading',
        message: `Heading "${heading}" appears ${count} times in the combined prompt`,
      });
    }
  }

  if (input.contextBudgetWarning) {
    diagnostics.push({
      severity: 'warning',
      code: 'budget-warning',
      message: input.contextBudgetWarning,
    });
  } else if ((input.tokenEstimate ?? 0) > 6000) {
    diagnostics.push({
      severity: 'warning',
      code: 'budget-warning',
      message: `Combined instructions are large (${input.tokenEstimate} est. tokens)`,
    });
  }

  return diagnostics;
}
