import {
  isBranchInOtherWorktree,
  shouldDetachBranchCheckout,
} from "@t3tools/client-runtime/checkout-branch";
import { T, Var, part, plural, useGT } from "gt-react";
import {
  AlertCircleIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  ChevronDownIcon,
  CloudIcon,
  GitBranchIcon,
  GitBranchPlusIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogAction,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import { ScrollArea } from "~/components/ui/scroll-area";
import { Switch } from "~/components/ui/switch";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { observeResize } from "~/lib/observeResize";
import { cn } from "~/lib/utils";
import { ChangesSection } from "./ChangesSection";
import { CommitComposerBox } from "./CommitComposerBox";
import { CommitGraphSection } from "./CommitGraphSection";
import { SourceControlDiffPreview } from "./SourceControlDiffPreview";
import type {
  SourceControlBranchOption,
  SourceControlCommitEntry,
  SourceControlCommitFile,
  SourceControlCommitMode,
  SourceControlDiffContent,
  SourceControlDiffTarget,
  SourceControlFileEntry,
  SourceControlGraphScope,
  SourceControlState,
} from "./sourceControlTypes";

const SPLIT_VIEW_MIN_WIDTH = 680;
const DEFAULT_SIDEBAR_WIDTH = 320;
const MIN_SIDEBAR_WIDTH = 240;
const MIN_DIFF_WIDTH = 280;

type PendingDiscard =
  | { readonly kind: "single"; readonly path: string; readonly isUntracked: boolean }
  | { readonly kind: "all"; readonly count: number };

export interface SourceControlViewProps {
  readonly state: SourceControlState;
  readonly commits: ReadonlyArray<SourceControlCommitEntry>;
  readonly branches?: ReadonlyArray<SourceControlBranchOption> | undefined;
  readonly graphScope?: SourceControlGraphScope | undefined;
  readonly selectedGraphBranch?: string | null | undefined;
  readonly selectedDiffTarget?: SourceControlDiffTarget | null | undefined;
  readonly selectedDiffContent?: SourceControlDiffContent | null | undefined;
  readonly expandedCommitSha?: string | null | undefined;
  readonly commitFilesBySha?:
    | Readonly<Record<string, ReadonlyArray<SourceControlCommitFile>>>
    | undefined;
  readonly loadingCommitFilesSha?: string | null | undefined;
  readonly hasMoreCommits?: boolean | undefined;
  readonly isLoading?: boolean | undefined;
  readonly isLoadingMoreCommits?: boolean | undefined;
  readonly isCommitting?: boolean | undefined;
  readonly isSyncing?: boolean | undefined;
  readonly isBusy?: boolean | undefined;
  readonly errorMessage?: string | null | undefined;
  readonly commitMessage?: string | undefined;
  readonly onCommitMessageChange?: ((message: string) => void) | undefined;
  readonly onCommit: (
    message: string,
    mode: SourceControlCommitMode,
  ) => boolean | void | Promise<boolean | void>;
  readonly onSelectDiffTarget?: ((target: SourceControlDiffTarget | null) => void) | undefined;
  readonly onStageFile?: ((path: string) => void) | undefined;
  readonly onUnstageFile?: ((path: string) => void) | undefined;
  readonly onDiscardFile?: ((path: string, isUntracked: boolean) => void) | undefined;
  readonly onStageAll?: (() => void) | undefined;
  readonly onUnstageAll?: (() => void) | undefined;
  readonly onDiscardAll?: (() => void) | undefined;
  readonly onGraphScopeChange?:
    | ((scope: SourceControlGraphScope, branchName?: string) => void)
    | undefined;
  readonly onPull?: (() => void) | undefined;
  readonly onFetch?: (() => void) | undefined;
  readonly onFetchPrune?: (() => void) | undefined;
  readonly onPush?: (() => void) | undefined;
  readonly onSync?: (() => void) | undefined;
  readonly onPublishBranch?: (() => void) | undefined;
  readonly onRefresh?: (() => void) | undefined;
  readonly onLoadMoreCommits?: (() => void) | undefined;
  readonly onToggleCommit?: ((commit: SourceControlCommitEntry) => void) | undefined;
  readonly onCreateBranch?:
    | ((branchName: string, checkout: boolean) => boolean | void | Promise<boolean | void>)
    | undefined;
  readonly onSwitchBranch?:
    | ((
        branchName: string,
        options?: { readonly detach?: boolean },
      ) => boolean | void | Promise<boolean | void>)
    | undefined;
  readonly onInitRepo?: (() => void) | undefined;
  readonly className?: string | undefined;
}

export function SourceControlView({
  state,
  commits,
  branches = [],
  graphScope = "auto",
  selectedGraphBranch = null,
  selectedDiffTarget = null,
  selectedDiffContent = null,
  expandedCommitSha,
  commitFilesBySha = {},
  loadingCommitFilesSha = null,
  hasMoreCommits = false,
  isLoading = false,
  isLoadingMoreCommits = false,
  isCommitting = false,
  isSyncing = false,
  isBusy = false,
  errorMessage = null,
  commitMessage,
  onCommitMessageChange,
  onCommit,
  onSelectDiffTarget,
  onStageFile,
  onUnstageFile,
  onDiscardFile,
  onStageAll,
  onUnstageAll,
  onDiscardAll,
  onGraphScopeChange,
  onPull,
  onFetch,
  onFetchPrune,
  onPush,
  onSync,
  onPublishBranch,
  onRefresh,
  onLoadMoreCommits,
  onToggleCommit,
  onCreateBranch,
  onSwitchBranch,
  onInitRepo,
  className,
}: SourceControlViewProps) {
  const gt = useGT();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH);
  const [isResizing, setIsResizing] = useState(false);

  const [filterQuery, setFilterQuery] = useState("");
  const [showFilterBar, setShowFilterBar] = useState(false);

  const [branchPopoverOpen, setBranchPopoverOpen] = useState(false);
  const [branchSearch, setBranchSearch] = useState("");
  const [detachCheckout, setDetachCheckout] = useState(false);
  const detachSwitchId = useId();
  const [createBranchOpen, setCreateBranchOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState("");
  const [isCreatingBranch, setIsCreatingBranch] = useState(false);

  const [pendingDiscard, setPendingDiscard] = useState<PendingDiscard | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- observes container width to toggle split vs stacked diff layout
  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    return observeResize(element, (entries) => {
      const width = entries[0]?.contentRect.width;
      if (width !== undefined) {
        setContainerWidth(width);
      }
    });
  }, []);

  const normalizedFilter = filterQuery.trim().toLowerCase();
  const isFiltered = normalizedFilter.length > 0;

  const matchesFile = (entry: SourceControlFileEntry): boolean => {
    if (!isFiltered) return true;
    return (
      entry.path.toLowerCase().includes(normalizedFilter) ||
      (entry.oldPath?.toLowerCase().includes(normalizedFilter) ?? false)
    );
  };

  const matchesCommit = (commit: SourceControlCommitEntry): boolean => {
    if (!isFiltered) return true;
    return (
      commit.subject.toLowerCase().includes(normalizedFilter) ||
      commit.shortSha.toLowerCase().includes(normalizedFilter) ||
      commit.authorName.toLowerCase().includes(normalizedFilter) ||
      commit.refs.some((ref) => ref.name.toLowerCase().includes(normalizedFilter))
    );
  };

  const filteredConflicts = state.conflicts.filter(matchesFile);
  const filteredStaged = state.staged.filter(matchesFile);
  const filteredUnstaged = state.unstaged.filter(matchesFile);
  const filteredCommits = commits.filter(matchesCommit);

  const normalizedBranchSearch = branchSearch.trim().toLowerCase();
  const filteredBranches = branches.filter((item) =>
    normalizedBranchSearch ? item.name.toLowerCase().includes(normalizedBranchSearch) : true,
  );
  const localBranchItems = filteredBranches.filter((item) => !item.isRemote);
  const remoteBranchItems = filteredBranches.filter((item) => item.isRemote);

  const hasSelectedDiff = selectedDiffTarget !== null && selectedDiffContent !== null;
  const isSplitLayout = containerWidth >= SPLIT_VIEW_MIN_WIDTH;
  const maxSidebarWidth = Math.max(MIN_SIDEBAR_WIDTH, containerWidth - MIN_DIFF_WIDTH);
  const clampedSidebarWidth = Math.min(Math.max(sidebarWidth, MIN_SIDEBAR_WIDTH), maxSidebarWidth);

  const handleResizePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    setIsResizing(true);

    const startX = event.clientX;
    const startWidth = clampedSidebarWidth;

    const handleMove = (moveEvent: globalThis.PointerEvent) => {
      const next = startWidth + (moveEvent.clientX - startX);
      setSidebarWidth(Math.min(Math.max(next, MIN_SIDEBAR_WIDTH), maxSidebarWidth));
    };

    const handleUp = () => {
      setIsResizing(false);
      target.removeEventListener("pointermove", handleMove);
      target.removeEventListener("pointerup", handleUp);
      target.removeEventListener("pointercancel", handleUp);
    };

    target.addEventListener("pointermove", handleMove);
    target.addEventListener("pointerup", handleUp);
    target.addEventListener("pointercancel", handleUp);
  };

  const handleResizeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 48 : 16;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setSidebarWidth(Math.max(MIN_SIDEBAR_WIDTH, clampedSidebarWidth - step));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setSidebarWidth(Math.min(maxSidebarWidth, clampedSidebarWidth + step));
    }
  };

  const trimmedBranchName = newBranchName.trim();
  const hasInvalidBranchSpaces = /\s/u.test(trimmedBranchName);
  const canSubmitNewBranch =
    trimmedBranchName.length > 0 && !hasInvalidBranchSpaces && !isCreatingBranch;

  const handleCreateBranchSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmitNewBranch || !onCreateBranch) return;
    setIsCreatingBranch(true);
    const result = await Promise.resolve()
      .then(() => onCreateBranch(trimmedBranchName, true))
      .catch(() => false);
    setIsCreatingBranch(false);
    if (result !== false) {
      setNewBranchName("");
      setCreateBranchOpen(false);
    }
  };

  const handleConfirmDiscard = () => {
    const current = pendingDiscard;
    setPendingDiscard(null);
    if (!current) return;
    if (current.kind === "all") {
      onDiscardAll?.();
      return;
    }
    onDiscardFile?.(current.path, current.isUntracked);
  };

  const handleSelectCommitFile = (
    commit: SourceControlCommitEntry,
    file: SourceControlCommitFile,
  ) => {
    onSelectDiffTarget?.({
      kind: "commit",
      commitSha: commit.sha,
      shortSha: commit.shortSha,
      subject: commit.subject,
      path: file.path,
      oldPath: file.oldPath,
      status: file.status,
    });
  };

  if (!state.isGitRepo) {
    return (
      <div
        ref={rootRef}
        className={cn(
          "flex min-h-0 flex-1 flex-col items-center justify-center gap-3 bg-background p-6 text-center",
          className,
        )}
      >
        <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <GitBranchIcon className="size-5" />
        </div>
        <div className="flex max-w-xs flex-col gap-1">
          <h3 className="text-sm font-semibold text-foreground">
            <T>Not a Git Repository</T>
          </h3>
          <p className="text-xs text-muted-foreground">
            <T>
              Initialize a Git repository in this workspace to track changes, stage files, and view
              commit history.
            </T>
          </p>
        </div>
        {onInitRepo ? (
          <Button variant="default" size="sm" disabled={isBusy} onClick={onInitRepo}>
            <GitBranchPlusIcon />
            <T>Initialize Repository</T>
          </Button>
        ) : null}
      </div>
    );
  }

  const branchLabel = state.isDetached
    ? state.headSha
      ? state.headSha.slice(0, 7)
      : gt`Detached HEAD`
    : (state.branch ?? gt`No branch`);

  const sidebarContent = (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-col bg-background",
        hasSelectedDiff && isSplitLayout ? "shrink-0 border-r border-border/70" : "flex-1",
      )}
      style={hasSelectedDiff && isSplitLayout ? { width: clampedSidebarWidth } : undefined}
    >
      <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-border/70 px-2.5">
        <Popover
          open={branchPopoverOpen}
          onOpenChange={(open) => {
            setBranchPopoverOpen(open);
            if (!open) {
              setBranchSearch("");
              setDetachCheckout(false);
            }
          }}
        >
          <PopoverTrigger
            render={
              <Button
                variant="outline"
                size="compact"
                className="max-w-44 min-w-0"
                aria-label={gt`Switch Git branch`}
              />
            }
          >
            <GitBranchIcon className="text-primary" />
            <span dir="ltr" className="min-w-0 truncate">
              {branchLabel}
            </span>
            <ChevronDownIcon className="text-muted-foreground" />
          </PopoverTrigger>

          <PopoverPopup align="start" padding="compact" width="sm">
            <div className="flex flex-col gap-2">
              <Input
                size="compact"
                placeholder={gt`Filter branches...`}
                aria-label={gt`Filter branches`}
                value={branchSearch}
                onChange={(event) => setBranchSearch(event.target.value)}
              />

              <div className="flex max-h-56 flex-col gap-0.5 overflow-y-auto">
                {localBranchItems.length > 0 ? (
                  <>
                    <div className="px-2 py-1 text-3xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <T>Local Branches</T>
                    </div>
                    {localBranchItems.map((item) => {
                      const inOtherWorktree = isBranchInOtherWorktree({
                        current: item.isCurrent,
                        worktreePath: item.worktreePath,
                      });
                      const willDetach = shouldDetachBranchCheckout({
                        current: item.isCurrent,
                        worktreePath: item.worktreePath,
                        detach: detachCheckout,
                      });
                      const badge = inOtherWorktree
                        ? `${gt({ context: "git ref badge, checked out in another worktree" })`worktree`} · -d`
                        : willDetach
                          ? "-d"
                          : null;
                      return (
                        <button
                          key={`switch-local:${item.name}`}
                          type="button"
                          onClick={() => {
                            setBranchPopoverOpen(false);
                            void onSwitchBranch?.(
                              item.name,
                              willDetach ? { detach: true } : undefined,
                            );
                          }}
                          className="flex h-7 w-full cursor-pointer items-center gap-1.5 rounded-sm px-2 text-left text-xs text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        >
                          <CheckIcon
                            className={cn(
                              "size-3.5 shrink-0 text-primary",
                              !item.isCurrent && "opacity-0",
                            )}
                          />
                          <span dir="ltr" className="min-w-0 flex-1 truncate">
                            {item.name}
                          </span>
                          {badge ? (
                            <span className="shrink-0 text-3xs text-muted-foreground/60">
                              {badge}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </>
                ) : null}

                {remoteBranchItems.length > 0 ? (
                  <>
                    <div className="px-2 pt-2 pb-1 text-3xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <T>Remote Branches</T>
                    </div>
                    {remoteBranchItems.map((item) => (
                      <button
                        key={`switch-remote:${item.name}`}
                        type="button"
                        onClick={() => {
                          setBranchPopoverOpen(false);
                          void onSwitchBranch?.(
                            item.name,
                            detachCheckout ? { detach: true } : undefined,
                          );
                        }}
                        className="flex h-7 w-full cursor-pointer items-center gap-1.5 rounded-sm px-2 text-left text-xs text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      >
                        <CloudIcon className="size-3.5 shrink-0 text-warning-foreground" />
                        <span dir="ltr" className="min-w-0 flex-1 truncate">
                          {item.name}
                        </span>
                        {detachCheckout ? (
                          <span className="shrink-0 text-3xs text-muted-foreground/60">-d</span>
                        ) : null}
                      </button>
                    ))}
                  </>
                ) : null}

                {localBranchItems.length === 0 && remoteBranchItems.length === 0 ? (
                  <div className="px-2 py-3 text-center text-xs text-muted-foreground">
                    <T>No matching branches</T>
                  </div>
                ) : null}
              </div>

              <label
                htmlFor={detachSwitchId}
                className="flex cursor-pointer items-center justify-between gap-2 border-t border-border/70 px-1 pt-2 text-xs"
              >
                <span className="truncate font-medium text-muted-foreground">
                  <T>Checkout detached (-d)</T>
                </span>
                <Switch
                  id={detachSwitchId}
                  checked={detachCheckout}
                  size="sm"
                  aria-label={gt`Checkout detached (-d)`}
                  onCheckedChange={(checked) => setDetachCheckout(Boolean(checked))}
                />
              </label>

              {onCreateBranch ? (
                <div className="border-t border-border/70 pt-1.5">
                  <Button
                    className="w-full"
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      setBranchPopoverOpen(false);
                      setCreateBranchOpen(true);
                    }}
                  >
                    <GitBranchPlusIcon />
                    <T>Create Branch...</T>
                  </Button>
                </div>
              ) : null}
            </div>
          </PopoverPopup>
        </Popover>

        {state.aheadCount > 0 || state.behindCount > 0 ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md bg-muted px-1.5 font-mono text-2xs text-muted-foreground tabular-nums select-none" />
              }
            >
              {state.behindCount > 0 ? (
                <span className="inline-flex items-center gap-0.5">
                  <ArrowDownIcon className="size-2.5" />
                  {state.behindCount}
                </span>
              ) : null}
              {state.aheadCount > 0 ? (
                <span className="inline-flex items-center gap-0.5">
                  <ArrowUpIcon className="size-2.5" />
                  {state.aheadCount}
                </span>
              ) : null}
            </TooltipTrigger>
            <TooltipPopup side="bottom">
              {gt`${{ behind: state.behindCount }} behind, ${{ ahead: state.aheadCount }} ahead`}
            </TooltipPopup>
          </Tooltip>
        ) : null}

        <div className="ms-auto flex shrink-0 items-center gap-1">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  size="icon-xs"
                  variant={showFilterBar || filterQuery.length > 0 ? "secondary" : "ghost-muted"}
                  aria-label={gt`Filter changes and commits`}
                  onClick={() => {
                    if (showFilterBar && filterQuery.length === 0) {
                      setShowFilterBar(false);
                    } else {
                      setShowFilterBar((open) => !open);
                    }
                  }}
                />
              }
            >
              <SearchIcon />
            </TooltipTrigger>
            <TooltipPopup side="bottom">{gt`Filter changes and commits`}</TooltipPopup>
          </Tooltip>
        </div>
      </div>

      {showFilterBar || filterQuery.length > 0 ? (
        <div className="flex shrink-0 items-center gap-1.5 border-b border-border/70 bg-muted/30 px-2.5 py-1.5">
          <Input
            size="compact"
            placeholder={gt`Filter files and commits...`}
            aria-label={gt`Filter files and commits`}
            value={filterQuery}
            onChange={(event) => setFilterQuery(event.target.value)}
          />
          {filterQuery.length > 0 ? (
            <Button
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt`Clear filter`}
              onClick={() => setFilterQuery("")}
            >
              <XIcon />
            </Button>
          ) : null}
        </div>
      ) : null}

      {errorMessage ? (
        <div className="flex shrink-0 items-start gap-2 border-b border-destructive/30 bg-error-surface px-3 py-2 text-xs text-destructive-foreground">
          <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0" />
          <span className="min-w-0 flex-1 break-words">{errorMessage}</span>
        </div>
      ) : null}

      <CommitComposerBox
        branch={state.branch}
        upstream={state.upstream}
        isDetached={state.isDetached}
        stagedCount={state.staged.length}
        unstagedCount={state.unstaged.length}
        conflictsCount={state.conflicts.length}
        aheadCount={state.aheadCount}
        behindCount={state.behindCount}
        isCommitting={isCommitting}
        isSyncing={isSyncing}
        message={commitMessage}
        onMessageChange={onCommitMessageChange}
        onCommit={onCommit}
        onSync={onSync}
        onPublishBranch={onPublishBranch}
      />

      <ScrollArea className="min-h-0 flex-1" focusRing={false}>
        <div className="flex min-h-full flex-col">
          <ChangesSection
            conflicts={filteredConflicts}
            staged={filteredStaged}
            unstaged={filteredUnstaged}
            selectedTarget={selectedDiffTarget}
            isBusy={isBusy || isCommitting}
            isFiltered={isFiltered}
            onSelectFile={(target) => onSelectDiffTarget?.(target)}
            onStageFile={onStageFile}
            onUnstageFile={onUnstageFile}
            onDiscardFile={
              onDiscardFile
                ? (entry) =>
                    setPendingDiscard({
                      kind: "single",
                      path: entry.path,
                      isUntracked: entry.status === "untracked",
                    })
                : undefined
            }
            onStageAll={onStageAll}
            onUnstageAll={onUnstageAll}
            onDiscardAll={
              onDiscardAll
                ? () =>
                    setPendingDiscard({
                      kind: "all",
                      count: state.unstaged.length,
                    })
                : undefined
            }
          />

          <CommitGraphSection
            commits={filteredCommits}
            headSha={state.headSha}
            branch={state.branch}
            upstream={state.upstream}
            aheadCount={state.aheadCount}
            behindCount={state.behindCount}
            graphScope={graphScope}
            selectedBranch={selectedGraphBranch}
            branches={branches}
            isLoading={isLoading}
            isSyncing={isSyncing}
            isFiltered={isFiltered}
            hasMore={hasMoreCommits && !isFiltered}
            isLoadingMore={isLoadingMoreCommits}
            expandedCommitSha={expandedCommitSha}
            commitFilesBySha={commitFilesBySha}
            loadingCommitFilesSha={loadingCommitFilesSha}
            selectedDiffTarget={selectedDiffTarget}
            onScopeChange={onGraphScopeChange}
            onPull={onPull}
            onFetch={onFetch}
            onFetchPrune={onFetchPrune}
            onPush={onPush}
            onRefresh={onRefresh}
            onLoadMore={onLoadMoreCommits}
            onToggleCommit={onToggleCommit}
            onSelectCommitFile={handleSelectCommitFile}
            onOpenCreateBranch={onCreateBranch ? () => setCreateBranchOpen(true) : undefined}
            onOpenSwitchBranch={onSwitchBranch ? () => setBranchPopoverOpen(true) : undefined}
            onStageAll={onStageAll}
            onUnstageAll={onUnstageAll}
          />
        </div>
      </ScrollArea>
    </div>
  );

  return (
    <div
      ref={rootRef}
      className={cn("flex min-h-0 flex-1 overflow-hidden bg-background", className)}
    >
      {hasSelectedDiff && !isSplitLayout ? (
        <SourceControlDiffPreview
          target={selectedDiffTarget}
          diff={selectedDiffContent}
          showBackButton
          isBusy={isBusy}
          onClose={() => onSelectDiffTarget?.(null)}
          onStageFile={onStageFile}
          onUnstageFile={onUnstageFile}
          onDiscardFile={
            onDiscardFile
              ? (target) =>
                  setPendingDiscard({
                    kind: "single",
                    path: target.path,
                    isUntracked: target.kind === "untracked",
                  })
              : undefined
          }
        />
      ) : (
        <>
          {sidebarContent}

          {hasSelectedDiff && isSplitLayout ? (
            <>
              <div
                role="separator"
                tabIndex={0}
                aria-orientation="vertical"
                aria-label={gt`Resize source control sidebar`}
                aria-valuemin={MIN_SIDEBAR_WIDTH}
                aria-valuemax={maxSidebarWidth}
                aria-valuenow={clampedSidebarWidth}
                onPointerDown={handleResizePointerDown}
                onKeyDown={handleResizeKeyDown}
                className={cn(
                  "w-1 shrink-0 cursor-col-resize bg-transparent outline-none transition-colors hover:bg-primary/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  isResizing && "bg-primary/60",
                )}
              />
              <SourceControlDiffPreview
                target={selectedDiffTarget}
                diff={selectedDiffContent}
                showBackButton={false}
                isBusy={isBusy}
                onClose={() => onSelectDiffTarget?.(null)}
                onStageFile={onStageFile}
                onUnstageFile={onUnstageFile}
                onDiscardFile={
                  onDiscardFile
                    ? (target) =>
                        setPendingDiscard({
                          kind: "single",
                          path: target.path,
                          isUntracked: target.kind === "untracked",
                        })
                    : undefined
                }
              />
            </>
          ) : null}
        </>
      )}

      <Dialog
        open={createBranchOpen}
        onOpenChange={(open) => {
          setCreateBranchOpen(open);
          if (!open) setNewBranchName("");
        }}
      >
        <DialogPopup>
          <form onSubmit={(event) => void handleCreateBranchSubmit(event)}>
            <DialogHeader>
              <DialogTitle>
                <T>Create Branch</T>
              </DialogTitle>
              <DialogDescription>
                <T>
                  Create a new branch from <Var>{branchLabel}</Var> and check it out immediately.
                </T>
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-1.5 px-6 pb-4">
              <Input
                autoFocus
                font="mono"
                aria-label={gt`Branch name`}
                placeholder={gt`feat/new-branch`}
                value={newBranchName}
                disabled={isCreatingBranch}
                onChange={(event) => setNewBranchName(event.target.value)}
              />
              {hasInvalidBranchSpaces ? (
                <p className="text-xs text-destructive-foreground">
                  <T>Branch names cannot contain spaces.</T>
                </p>
              ) : null}
            </div>

            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>
                <T>Cancel</T>
              </DialogClose>
              <DialogAction type="submit" variant="default" disabled={!canSubmitNewBranch}>
                <T>Create Branch</T>
              </DialogAction>
            </DialogFooter>
          </form>
        </DialogPopup>
      </Dialog>

      <AlertDialog
        open={pendingDiscard !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDiscard(null);
        }}
      >
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingDiscard?.kind === "all" ? (
                <T>Discard all changes?</T>
              ) : (
                <T>Discard changes?</T>
              )}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDiscard?.kind === "all" ? (
                gt`${plural(
                  { count: pendingDiscard.count },
                  {
                    one: part`This will permanently discard ${{ count: pendingDiscard.count }} modified or untracked file. This action cannot be undone.`,
                    other: part`This will permanently discard ${{ count: pendingDiscard.count }} modified or untracked files. This action cannot be undone.`,
                  },
                )}`
              ) : pendingDiscard?.isUntracked ? (
                <T>
                  This will permanently delete the untracked file{" "}
                  <code dir="ltr" className="font-mono text-foreground">
                    <Var>{pendingDiscard.path}</Var>
                  </code>
                  . This action cannot be undone.
                </T>
              ) : pendingDiscard ? (
                <T>
                  This will revert all unstaged changes in{" "}
                  <code dir="ltr" className="font-mono text-foreground">
                    <Var>{pendingDiscard.path}</Var>
                  </code>
                  . This action cannot be undone.
                </T>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>
              <T>Cancel</T>
            </AlertDialogClose>
            <Button variant="destructive" onClick={handleConfirmDiscard}>
              <T>Discard Changes</T>
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </div>
  );
}
