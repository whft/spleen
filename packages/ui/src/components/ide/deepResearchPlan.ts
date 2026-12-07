export type ResearchPlanStepStatus = 'planned' | 'running' | 'done';

export interface ResearchPlanStep {
  id: string;
  text: string;
  status: ResearchPlanStepStatus;
}

export function buildDefaultResearchSteps(query: string): ResearchPlanStep[] {
  const clean = query.trim() || 'topic';
  return [
    { id: 'step-1', text: `Define '${clean}' contexts and list relevant domains to evaluate.`, status: 'planned' },
    { id: 'step-2', text: 'Collect measurable performance data and primary-source benchmarks.', status: 'planned' },
    { id: 'step-3', text: 'Gather expert opinions, technical writeups, and community consensus.', status: 'planned' },
    { id: 'step-4', text: 'Compare contenders across metrics and summarize strengths and weaknesses.', status: 'planned' },
    { id: 'step-5', text: 'Explain ambiguity and provide a reasoned conclusion with citations.', status: 'planned' },
  ];
}

export function deriveResearchPlanTitle(query: string): string {
  const words = query.trim().split(/\s+/).filter(Boolean).slice(0, 3);
  if (words.length === 0) return 'Deep research plan';
  const joined = words.join(' ');
  const capitalized = joined.charAt(0).toUpperCase() + joined.slice(1);
  return `${capitalized} research`;
}
