import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { Input } from '@/components/ui/input';
import { ToolbarTooltipButton } from '@/components/ui/action-toolbar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { GitignoredToggleButton } from '@/components/layout/GitignoredToggleButton';
import { cn } from '@/lib/utils';

interface FileTreeToolbarProps {
  isMobile: boolean;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  searchPlaceholder: string;
  clearSearchLabel: string;
  newFileLabel: string;
  newFolderLabel: string;
  uploadLabel: string;
  refreshLabel: string;
  canUpload: boolean;
  isUploading: boolean;
  hasRoot: boolean;
  onCreateFile: () => void;
  onCreateFolder: () => void;
  onUpload: () => void;
  onRefresh: () => void;
}

export const FileTreeToolbar: React.FC<FileTreeToolbarProps> = ({
  isMobile,
  searchQuery,
  onSearchChange,
  searchInputRef,
  searchPlaceholder,
  clearSearchLabel,
  newFileLabel,
  newFolderLabel,
  uploadLabel,
  refreshLabel,
  canUpload,
  isUploading,
  hasRoot,
  onCreateFile,
  onCreateFolder,
  onUpload,
  onRefresh,
}) => (
  <div className={cn('flex flex-col gap-1.5 border-b border-border/70 py-2', isMobile ? 'px-3' : 'px-2.5')}>
    <div className="flex items-center justify-between gap-1">
      <span className="ps-0.5 text-[11px] font-medium text-muted-foreground">Explorer</span>
      <div className="flex items-center gap-0.5">
        <ToolbarTooltipButton
          label={newFileLabel}
          icon="file-add"
          className="size-7 rounded-lg"
          iconClassName="size-3.5"
          onClick={onCreateFile}
        />
        <ToolbarTooltipButton
          label={newFolderLabel}
          icon="folder-add"
          className="size-7 rounded-lg"
          iconClassName="size-3.5"
          onClick={onCreateFolder}
        />
        {canUpload ? (
          <ToolbarTooltipButton
            label={uploadLabel}
            icon={isUploading ? 'loader-4' : 'upload-2'}
            className="size-7 rounded-lg"
            iconClassName={cn('size-3.5', isUploading && 'animate-spin')}
            disabled={!hasRoot || isUploading}
            onClick={onUpload}
          />
        ) : null}
        <GitignoredToggleButton className="size-7 rounded-lg" iconClassName="size-3.5" />
        <ToolbarTooltipButton
          label={refreshLabel}
          icon="refresh"
          className="size-7 rounded-lg"
          iconClassName="size-3.5"
          onClick={onRefresh}
        />
      </div>
    </div>

    <div className="relative w-full min-w-0">
      <Icon name="search" className="pointer-events-none absolute inset-s-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={searchInputRef}
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={searchPlaceholder}
        className="h-8 w-full rounded-lg bg-[var(--surface-elevated)] ps-8 pe-8 typography-meta"
      />
      {searchQuery.trim().length > 0 ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={clearSearchLabel}
              className="absolute inset-e-2 top-1/2 inline-flex size-4 -translate-y-1/2 items-center justify-center text-muted-foreground hover:text-foreground"
              onClick={() => {
                onSearchChange('');
                searchInputRef.current?.focus();
              }}
            >
              <Icon name="close" className="size-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>{clearSearchLabel}</TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  </div>
);
