export type TourTrackId = 'essentials' | 'computer-use' | 'remote-access' | 'session-import';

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
        title: 'Composer & Slash Commands',
        description: 'Type normal prompts or use slash commands such as /compact, /fork, /undo, and /import.',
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
        id: 'computer-use-page',
        title: 'Computer Use',
        description: 'Turn on Computer use under Settings, General, Spleen tools. A pill shows while the agent works, and Esc stops it.',
      },
      {
        id: 'settings-replay',
        title: 'Settings, Themes & Tutorials',
        description: 'Customize Midnight Glass dark/light themes, providers, remote Private Relay, or replay any tutorial anytime from Settings.',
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
        description: 'Reversible observations and consequential actions (submitting forms, clipboard writes, uploads) are separated. Grant or deny each permission under Settings, Computer use.',
      },
      {
        id: 'cu-takeover',
        title: 'Take Over & Return Control',
        description: 'Take Over immediately suspends synthetic input so you can step in manually without cancelling the running work. Return Control captures a fresh observation.',
      },
      {
        id: 'cu-estop',
        title: 'Exclusive Input Lease & Emergency Stop',
        description: 'Only one agent can hold physical desktop input at a time. Emergency Stop immediately revokes all leases and halts input across every agent.',
      },
    ],
  },
  {
    id: 'remote-access',
    title: 'Remote Access & Phone Pairing',
    subtitle: 'Connect your phone over Wi-Fi or a self-hosted Private Relay.',
    steps: [
      {
        id: 'remote-modes',
        title: 'Local Wi-Fi vs Access from Anywhere',
        description: 'Open Settings → Tunnel / Remote Access. Same Wi-Fi works instantly over encrypted direct LAN. For cellular/anywhere access, configure your own Private Relay (SPLEEN_RELAY_URL) or Tailscale/Cloudflare Tunnel.',
      },
      {
        id: 'remote-qr',
        title: 'Single-Use QR Pairing',
        description: 'Click Generate Pairing QR Code to mint a 10-minute single-use credential with an 8-character verification fingerprint. Scan it with Spleen Mobile or open the link in your phone browser.',
      },
      {
        id: 'remote-revoke',
        title: 'Live Device Management & Revocation',
        description: 'Desktop and phone share the same authoritative runtime state. Monitor sessions, approve actions, or revoke any paired device in one click.',
      },
    ],
  },
  {
    id: 'session-import',
    title: 'Import External AI Sessions',
    subtitle: 'Bring Claude Code, Codex CLI, Copilot CLI, and Gemini CLI chats into Spleen.',
    steps: [
      {
        id: 'import-commands',
        title: 'Slash Commands & Auto-Discovery',
        description: 'Type /import, /import-claude, /resume-codex, /import-copilot, or /import-gemini in the composer to discover local transcripts or pick a .json/.jsonl file.',
      },
      {
        id: 'import-safety',
        title: 'Dry-Run Preview & Secret Redaction',
        description: 'Preview message counts, tool calls, detected goals, and duplicates before importing. API keys and tokens are redacted automatically and historical shell commands are never auto-executed.',
      },
    ],
  },
];

export const getTourTrack = (id: TourTrackId): TourTrack => (
  TOUR_TRACKS.find((track) => track.id === id) ?? TOUR_TRACKS[0]
);
