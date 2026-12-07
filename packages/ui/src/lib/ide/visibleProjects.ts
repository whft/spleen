import type { ProjectEntry } from '@/lib/api/types';
import { isChatDirectoryForHome } from '@/lib/chatDirectories';

export function filterVisibleProjects(
  projects: readonly ProjectEntry[],
  homeDirectory: string | null | undefined,
): ProjectEntry[] {
  return projects.filter((project) => !isChatDirectoryForHome(project.path, homeDirectory));
}
