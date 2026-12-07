import { describe, expect, test } from 'bun:test';
import { lintInstructions } from './instructionsLinter';

describe('lintInstructions', () => {
  test('detects undefined template variables, layer conflicts, duplicate headings, and budget warnings', () => {
    const diagnostics = lintInstructions({
      editorContent: 'Use {{workspaceDir}} and {{missingVar}}.',
      effectiveText: '# Rules\nOne\n\n# Rules\nTwo',
      conflicts: [
        {
          layer: 'workspace',
          winnerPath: '/repo/AGENTS.md',
          supersededPaths: ['/repo/.agents/AGENTS.md'],
        },
      ],
      tokenEstimate: 7200,
      contextBudgetWarning: null,
    });

    expect(diagnostics.map((d) => d.code)).toEqual([
      'layer-conflict',
      'undefined-variable',
      'duplicate-heading',
      'budget-warning',
    ]);
  });

  test('returns empty diagnostics for clean instructions', () => {
    const diagnostics = lintInstructions({
      editorContent: 'Follow {{role}} rules in {{workspaceDir}}.',
      effectiveText: '# Global\nStay concise.\n\n# Role\nVerify tests.',
      tokenEstimate: 120,
    });

    expect(diagnostics).toEqual([]);
  });
});
