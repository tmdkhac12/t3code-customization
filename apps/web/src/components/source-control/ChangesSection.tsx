import { T, useGT } from "gt-react";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  FileDiffIcon,
  MinusIcon,
  PlusIcon,
  Undo2Icon,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { PierreEntryIcon } from "~/components/chat/PierreEntryIcon";
import { Button } from "~/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { useRenderedAppearance } from "~/hooks/useTheme";
import { cn } from "~/lib/utils";
import {
  isSameDiffTarget,
  splitFilePath,
  type SourceControlDiffTarget,
  type SourceControlFileEntry,
  type SourceControlFileStatus,
} from "./sourceControlTypes";

function getStatusVisual(status: SourceControlFileStatus): {
  readonly letter: string;
  readonly className: string;
} {
  switch (status) {
    case "modified":
      return { letter: "M", className: "text-warning-foreground" };
    case "added":
      return { letter: "A", className: "text-success-foreground" };
    case "untracked":
      return { letter: "U", className: "text-success-foreground" };
    case "deleted":
      return { letter: "D", className: "text-destructive-foreground" };
    case "renamed":
      return { letter: "R", className: "text-info-foreground" };
    case "copied":
      return { letter: "C", className: "text-info-foreground" };
    case "typechange":
      return { letter: "T", className: "text-info-foreground" };
    case "unmerged":
      return { letter: "!", className: "text-error-foreground" };
  }
}

function getStatusLabel(status: SourceControlFileStatus, gt: ReturnType<typeof useGT>): string {
  switch (status) {
    case "modified":
      return gt({ context: "git file status" })`Modified`;
    case "added":
      return gt({ context: "git file status" })`Added`;
    case "untracked":
      return gt({ context: "git file status" })`Untracked`;
    case "deleted":
      return gt({ context: "git file status" })`Deleted`;
    case "renamed":
      return gt({ context: "git file status" })`Renamed`;
    case "copied":
      return gt({ context: "git file status" })`Copied`;
    case "typechange":
      return gt({ context: "git file status" })`Type changed`;
    case "unmerged":
      return gt({ context: "git file status" })`Merge conflict`;
  }
}

function SectionGroupHeader({
  label,
  count,
  expanded,
  tone = "default",
  onToggle,
  actions,
}: {
  readonly label: ReactNode;
  readonly count: number;
  readonly expanded: boolean;
  readonly tone?: "default" | "danger" | undefined;
  readonly onToggle: () => void;
  readonly actions?: ReactNode;
}) {
  return (
    <div className="group/section flex h-7 items-center gap-1 px-2 select-none hover:bg-accent/50">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-1 rounded-sm py-0.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {expanded ? (
          <ChevronDownIcon className="size-3.5 shrink-0" />
        ) : (
          <ChevronRightIcon className="size-3.5 shrink-0" />
        )}
        <span className="truncate">{label}</span>
      </button>

      {actions ? (
        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-focus-within/section:opacity-100 group-hover/section:opacity-100">
          {actions}
        </div>
      ) : null}

      <span
        className={cn(
          "inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 text-3xs font-semibold tabular-nums",
          tone === "danger"
            ? "bg-destructive/15 text-destructive-foreground"
            : "bg-muted text-muted-foreground",
        )}
      >
        {count}
      </span>
    </div>
  );
}

function RowIconAction({
  label,
  disabled,
  destructive = false,
  onClick,
  children,
}: {
  readonly label: string;
  readonly disabled?: boolean | undefined;
  readonly destructive?: boolean | undefined;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            size="icon-micro"
            variant={destructive ? "ghost-destructive" : "ghost-muted"}
            aria-label={label}
            disabled={disabled}
            onClick={(event) => {
              event.stopPropagation();
              onClick();
            }}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipPopup side="top">{label}</TooltipPopup>
    </Tooltip>
  );
}

function FileChangeRow({
  entry,
  sectionKind,
  isSelected,
  isBusy,
  theme,
  onSelect,
  onStage,
  onUnstage,
  onDiscard,
}: {
  readonly entry: SourceControlFileEntry;
  readonly sectionKind: "staged" | "unstaged" | "conflict";
  readonly isSelected: boolean;
  readonly isBusy: boolean;
  readonly theme: "light" | "dark";
  readonly onSelect: () => void;
  readonly onStage?: (() => void) | undefined;
  readonly onUnstage?: (() => void) | undefined;
  readonly onDiscard?: (() => void) | undefined;
}) {
  const gt = useGT();
  const { basename, directory } = splitFilePath(entry.path);
  const visual = getStatusVisual(entry.status);
  const statusLabel = getStatusLabel(entry.status, gt);

  const hasDiffCounts =
    (entry.insertions !== undefined && entry.insertions > 0) ||
    (entry.deletions !== undefined && entry.deletions > 0);

  return (
    <div
      className={cn(
        "group/row flex h-7 items-center gap-1 px-2 text-xs transition-colors",
        isSelected ? "bg-accent text-accent-foreground" : "hover:bg-accent/50",
      )}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              onClick={onSelect}
              className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-sm ps-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            />
          }
        >
          <PierreEntryIcon
            pathValue={entry.path}
            kind="file"
            theme={theme}
            className="size-3.5 shrink-0"
          />
          <span
            dir="ltr"
            className={cn(
              "shrink-0 truncate font-medium text-foreground",
              entry.status === "deleted" && "line-through opacity-75",
            )}
          >
            {basename}
          </span>
          {directory ? (
            <span dir="ltr" className="min-w-0 flex-1 truncate text-2xs text-muted-foreground">
              {directory}
            </span>
          ) : null}
        </TooltipTrigger>
        <TooltipPopup side="right" variant="path">
          {entry.oldPath ? `${entry.oldPath} -> ${entry.path}` : entry.path}
        </TooltipPopup>
      </Tooltip>

      <div className="flex w-0 shrink-0 items-center gap-0.5 overflow-hidden opacity-0 transition-opacity group-focus-within/row:w-auto group-focus-within/row:overflow-visible group-focus-within/row:opacity-100 group-hover/row:w-auto group-hover/row:overflow-visible group-hover/row:opacity-100">
        <RowIconAction label={gt`Open diff`} disabled={isBusy} onClick={onSelect}>
          <FileDiffIcon />
        </RowIconAction>
        {sectionKind === "unstaged" && onDiscard ? (
          <RowIconAction
            label={gt`Discard changes`}
            disabled={isBusy}
            destructive
            onClick={onDiscard}
          >
            <Undo2Icon />
          </RowIconAction>
        ) : null}
        {sectionKind !== "staged" && onStage ? (
          <RowIconAction
            label={sectionKind === "conflict" ? gt`Mark resolved & stage` : gt`Stage changes`}
            disabled={isBusy}
            onClick={onStage}
          >
            <PlusIcon />
          </RowIconAction>
        ) : null}
        {sectionKind === "staged" && onUnstage ? (
          <RowIconAction label={gt`Unstage changes`} disabled={isBusy} onClick={onUnstage}>
            <MinusIcon />
          </RowIconAction>
        ) : null}
      </div>

      {hasDiffCounts ? (
        <span className="hidden shrink-0 items-center gap-1 font-mono text-3xs tabular-nums group-focus-within/row:hidden group-hover/row:hidden sm:inline-flex">
          {entry.insertions !== undefined && entry.insertions > 0 ? (
            <span className="text-diff-addition-foreground">+{entry.insertions}</span>
          ) : null}
          {entry.deletions !== undefined && entry.deletions > 0 ? (
            <span className="text-diff-deletion-foreground">-{entry.deletions}</span>
          ) : null}
        </span>
      ) : null}

      <Tooltip>
        <TooltipTrigger
          render={
            <span
              className={cn(
                "w-4 shrink-0 text-center font-mono text-2xs font-semibold select-none",
                visual.className,
              )}
            />
          }
        >
          {visual.letter}
        </TooltipTrigger>
        <TooltipPopup side="left">{statusLabel}</TooltipPopup>
      </Tooltip>
    </div>
  );
}

export interface ChangesSectionProps {
  readonly conflicts: ReadonlyArray<SourceControlFileEntry>;
  readonly staged: ReadonlyArray<SourceControlFileEntry>;
  readonly unstaged: ReadonlyArray<SourceControlFileEntry>;
  readonly selectedTarget?: SourceControlDiffTarget | null | undefined;
  readonly isBusy?: boolean | undefined;
  readonly isFiltered?: boolean | undefined;
  readonly onSelectFile: (target: SourceControlDiffTarget) => void;
  readonly onStageFile?: ((path: string) => void) | undefined;
  readonly onUnstageFile?: ((path: string) => void) | undefined;
  readonly onDiscardFile?: ((entry: SourceControlFileEntry) => void) | undefined;
  readonly onStageAll?: (() => void) | undefined;
  readonly onUnstageAll?: (() => void) | undefined;
  readonly onDiscardAll?: (() => void) | undefined;
}

export function ChangesSection({
  conflicts,
  staged,
  unstaged,
  selectedTarget = null,
  isBusy = false,
  isFiltered = false,
  onSelectFile,
  onStageFile,
  onUnstageFile,
  onDiscardFile,
  onStageAll,
  onUnstageAll,
  onDiscardAll,
}: ChangesSectionProps) {
  const gt = useGT();
  const theme = useRenderedAppearance();
  const [conflictsOpen, setConflictsOpen] = useState(true);
  const [stagedOpen, setStagedOpen] = useState(true);
  const [changesOpen, setChangesOpen] = useState(true);

  return (
    <div className="flex flex-col border-b border-border/70 py-1">
      {conflicts.length > 0 ? (
        <section aria-label={gt`Merge Changes`}>
          <SectionGroupHeader
            label={<T>Merge Changes</T>}
            count={conflicts.length}
            expanded={conflictsOpen}
            tone="danger"
            onToggle={() => setConflictsOpen((open) => !open)}
          />
          {conflictsOpen ? (
            <div className="flex flex-col">
              {conflicts.map((entry) => {
                const target: SourceControlDiffTarget = {
                  kind: "conflict",
                  path: entry.path,
                  oldPath: entry.oldPath,
                  status: entry.status,
                };
                return (
                  <FileChangeRow
                    key={`conflict:${entry.path}`}
                    entry={entry}
                    sectionKind="conflict"
                    isSelected={isSameDiffTarget(selectedTarget, target)}
                    isBusy={isBusy}
                    theme={theme}
                    onSelect={() => onSelectFile(target)}
                    onStage={onStageFile ? () => onStageFile(entry.path) : undefined}
                  />
                );
              })}
            </div>
          ) : null}
        </section>
      ) : null}

      {staged.length > 0 ? (
        <section aria-label={gt`Staged Changes`}>
          <SectionGroupHeader
            label={<T>Staged Changes</T>}
            count={staged.length}
            expanded={stagedOpen}
            onToggle={() => setStagedOpen((open) => !open)}
            actions={
              onUnstageAll ? (
                <RowIconAction
                  label={gt`Unstage all changes`}
                  disabled={isBusy}
                  onClick={onUnstageAll}
                >
                  <MinusIcon />
                </RowIconAction>
              ) : null
            }
          />
          {stagedOpen ? (
            <div className="flex flex-col">
              {staged.map((entry) => {
                const target: SourceControlDiffTarget = {
                  kind: "staged",
                  path: entry.path,
                  oldPath: entry.oldPath,
                  status: entry.status,
                };
                return (
                  <FileChangeRow
                    key={`staged:${entry.path}`}
                    entry={entry}
                    sectionKind="staged"
                    isSelected={isSameDiffTarget(selectedTarget, target)}
                    isBusy={isBusy}
                    theme={theme}
                    onSelect={() => onSelectFile(target)}
                    onUnstage={onUnstageFile ? () => onUnstageFile(entry.path) : undefined}
                  />
                );
              })}
            </div>
          ) : null}
        </section>
      ) : null}

      <section aria-label={gt`Changes`}>
        <SectionGroupHeader
          label={<T>Changes</T>}
          count={unstaged.length}
          expanded={changesOpen}
          onToggle={() => setChangesOpen((open) => !open)}
          actions={
            unstaged.length > 0 ? (
              <>
                {onDiscardAll ? (
                  <RowIconAction
                    label={gt`Discard all changes`}
                    disabled={isBusy}
                    destructive
                    onClick={onDiscardAll}
                  >
                    <Undo2Icon />
                  </RowIconAction>
                ) : null}
                {onStageAll ? (
                  <RowIconAction
                    label={gt`Stage all changes`}
                    disabled={isBusy}
                    onClick={onStageAll}
                  >
                    <PlusIcon />
                  </RowIconAction>
                ) : null}
              </>
            ) : null
          }
        />
        {changesOpen ? (
          unstaged.length > 0 ? (
            <div className="flex flex-col">
              {unstaged.map((entry) => {
                const target: SourceControlDiffTarget = {
                  kind: entry.status === "untracked" ? "untracked" : "unstaged",
                  path: entry.path,
                  oldPath: entry.oldPath,
                  status: entry.status,
                };
                return (
                  <FileChangeRow
                    key={`unstaged:${entry.path}`}
                    entry={entry}
                    sectionKind="unstaged"
                    isSelected={isSameDiffTarget(selectedTarget, target)}
                    isBusy={isBusy}
                    theme={theme}
                    onSelect={() => onSelectFile(target)}
                    onStage={onStageFile ? () => onStageFile(entry.path) : undefined}
                    onDiscard={onDiscardFile ? () => onDiscardFile(entry) : undefined}
                  />
                );
              })}
            </div>
          ) : staged.length === 0 && conflicts.length === 0 ? (
            <div className="px-4 py-2 text-xs text-muted-foreground">
              {isFiltered ? <T>No matching changes</T> : <T>No changes in working tree</T>}
            </div>
          ) : null
        ) : null}
      </section>
    </div>
  );
}
