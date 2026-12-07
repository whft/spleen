import React from 'react';
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Blocks,
  BookOpen,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  Code2,
  Cpu,
  ExternalLink,
  FileDiff,
  FileText,
  Folder,
  FolderOpen,
  Gauge,
  GitBranch,
  Globe,
  Hand,
  Home,
  Layers,
  ListChecks,
  MessageCircle,
  MessageSquare,
  Monitor,
  PanelRight,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  SquarePen,
  Star,
  Telescope,
  Terminal,
  Timer,
  Trash2,
  Workflow,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type IdeIconName =
  | 'new-chat'
  | 'home'
  | 'automations'
  | 'plugins'
  | 'projects'
  | 'chat'
  | 'settings'
  | 'diffs'
  | 'files'
  | 'git'
  | 'terminal'
  | 'browser'
  | 'discord'
  | 'unknowncheats'
  | 'research'
  | 'computer'
  | 'instructions'
  | 'plan'
  | 'bots'
  | 'tools'
  | 'models'
  | 'quota'
  | 'workspace'
  | 'stop'
  | 'external'
  | 'close'
  | 'search'
  | 'check'
  | 'star'
  | 'refresh'
  | 'shield'
  | 'play'
  | 'arrow-right'
  | 'plus'
  | 'pause'
  | 'timer'
  | 'check-circle'
  | 'circle-dashed'
  | 'sparkles'
  | 'cpu'
  | 'camera'
  | 'hand'
  | 'send'
  | 'pencil'
  | 'trash'
  | 'chevron-down'
  | 'chevron-right'
  | 'arrow-up-right';

interface IdeIconProps {
  name: IdeIconName;
  size?: number;
  className?: string;
  active?: boolean;
  strokeWidth?: number;
}

const ICON_MAP = {
  'new-chat': SquarePen,
  home: Home,
  automations: Workflow,
  plugins: Blocks,
  projects: Folder,
  chat: MessageSquare,
  settings: Settings,
  diffs: FileDiff,
  files: FileText,
  git: GitBranch,
  terminal: Terminal,
  browser: Globe,
  discord: MessageCircle,
  unknowncheats: Code2,
  research: Telescope,
  computer: Monitor,
  instructions: BookOpen,
  plan: ListChecks,
  bots: Bot,
  tools: SlidersHorizontal,
  models: Layers,
  quota: Gauge,
  workspace: PanelRight,
  stop: Square,
  external: ExternalLink,
  close: X,
  search: Search,
  check: Check,
  star: Star,
  refresh: RefreshCw,
  shield: ShieldCheck,
  play: Play,
  'arrow-right': ArrowRight,
  plus: Plus,
  pause: Pause,
  timer: Timer,
  'check-circle': CheckCircle2,
  'circle-dashed': CircleDashed,
  sparkles: Sparkles,
  cpu: Cpu,
  camera: Camera,
  hand: Hand,
  send: ArrowUp,
  pencil: Pencil,
  trash: Trash2,
  'chevron-down': ChevronDown,
  'chevron-right': ChevronRight,
  'arrow-up-right': ArrowUpRight,
} as const;

export const IdeIcon: React.FC<IdeIconProps> = ({
  name,
  size = 16,
  className,
  active = false,
  strokeWidth = 1.75,
}) => {
  const IconComponent = name === 'projects' && active ? FolderOpen : ICON_MAP[name];
  const fill = name === 'star' && active ? 'currentColor' : 'none';
  return (
    <IconComponent
      size={size}
      strokeWidth={strokeWidth}
      fill={fill}
      aria-hidden="true"
      className={cn('shrink-0', className)}
    />
  );
};
