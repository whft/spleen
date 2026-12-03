export type TourTrackId = 'essentials' | 'autonomy' | 'computer-use';

export type TourStep = {
  id: string;
  title: string;
  description: string;
  targetSelector?: string;
  actionHint?: string;
  optional?: boolean;
};

export type TourTrack = {
  id: TourTrackId;
  title: string;
  subtitle: string;
  steps: readonly TourStep[];
};

export const TOUR_TRACKS: readonly TourTrack[] = [
  {
    id: 'essentials',
    title: 'Essentials Tour',
    subtitle: 'Quick 2-minute walkthrough of the Spleen workspace.',
    steps: [
      {
        id: 'sidebar-projects',
        title: 'Projects & Conversations',
        description: 'Manage repositories, switch worktrees, and track active, waiting, or completed sessions from the sidebar.',
        targetSelector: '[data-testid="sidebar"], aside',
        actionHint: 'Click any project or session row to switch context instantly.',
      },
      {
        id: 'composer-slash',
        title: 'Composer & Control Commands',
        description: 'Type normal prompts or use persistent control-plane slash commands: /goal, /loop, /autonomous, /status, /pause, /resume, /stop, and /swarm.',
        targetSelector: '[data-composer-bound], .oc-composer-surface',
        actionHint: 'Try typing / in the composer to open command autocomplete.',
      },
      {
        id: 'model-provider',
        title: 'Models, Providers & Free Zen Pool',
        description: 'Pick any connected provider or $0-cost OpenCode Zen model. Spleen automatically preserves sessions across provider rate limits.',
        targetSelector: '[data-testid="model-selector"], button[aria-label*="model" i]',
        optional: true,
      },
      {
        id: 'workspace-surfaces',
        title: 'Files, Diffs, Terminal & Browser',
        description: 'Inspect files, review diffs as guided walkthroughs, run integrated terminals, or preview live web apps beside your chat.',
        targetSelector: 'header',
      },
      {
        id: 'autonomy-lab',
        title: 'Autonomy, Swarms & Computer Use',
        description: 'Open Autonomy & Research Lab to monitor finite goals, ongoing loops, multi-agent Swarms, 5-tier MemFS memory, and Windows Computer Use.',
        actionHint: 'Open Autonomy Lab anytime from the header or via /goal and /autonomous.',
      },
      {
        id: 'settings-replay',
        title: 'Settings, Themes & Tutorials',
        description: 'Customize Midnight Glass dark/light themes, providers, remote Private Relay, or replay any tutorial anytime from Settings.',
      },
    ],
  },
  {
    id: 'autonomy',
    title: 'Autonomous Agents & Swarms',
    subtitle: 'Run persistent /goal, /loop, /autonomous, and multi-agent Swarms.',
    steps: [
      {
        id: 'auto-goal',
        title: 'Finite Goals (/goal)',
        description: 'Use /goal <objective> to pursue a verified finish line. Spleen continues across turns, compaction, and restarts until verification passes.',
        targetSelector: '.oc-composer-surface',
      },
      {
        id: 'auto-loop',
        title: 'Durable Schedules (/loop)',
        description: 'Use /loop 15m <instructions> or /loop 1h <instructions> to run recurring work with overlap prevention and missed-run policies.',
      },
      {
        id: 'auto-ongoing',
        title: 'Ongoing Responsibility (/autonomous)',
        description: 'Ongoing objectives run with unlimited turns, sleep intelligently when idle, and replan automatically instead of spamming Continue.',
      },
      {
        id: 'auto-operator',
        title: 'Talk Without Interrupting',
        description: 'Use /status to read durable progress or /redirect <instruction> to steer work at the next safe checkpoint without cancelling active tasks.',
      },
      {
        id: 'auto-recovery',
        title: 'Usage-Limit Continuity & Swarms',
        description: 'Rate limits park work cleanly without burning retries and resume automatically after reset. Use /swarm <goal> for parallel multi-agent DAGs.',
      },
    ],
  },
  {
    id: 'computer-use',
    title: 'Computer Use & Browser',
    subtitle: 'Understand semantic-first desktop & browser automation controls.',
    steps: [
      {
        id: 'cu-hierarchy',
        title: 'Semantic-First Control',
        description: 'Spleen prefers typed in-app tools first, Browser DOM/CDP second, Windows UI Automation (IUIAutomation) third, and visual coordinates as fallback.',
      },
      {
        id: 'cu-permissions',
        title: 'Scoped Permissions',
        description: 'Reversible observations and consequential actions (submitting forms, clipboard writes, uploads) are separated. Grant or deny each permission in Autonomy Lab → Computer Use.',
      },
      {
        id: 'cu-takeover',
        title: 'Take Over & Return Control',
        description: 'Take Over immediately suspends synthetic input so you can step in manually without losing the active objective. Return Control captures a fresh observation.',
      },
      {
        id: 'cu-estop',
        title: 'Exclusive Input Lease & Emergency Stop',
        description: 'Only one agent can hold physical desktop input at a time. Emergency Stop immediately revokes all leases and halts input across every agent.',
      },
    ],
  },
];

export const getTourTrack = (id: TourTrackId): TourTrack => (
  TOUR_TRACKS.find((track) => track.id === id) ?? TOUR_TRACKS[0]
);
