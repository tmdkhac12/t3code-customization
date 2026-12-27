import { T, useGT } from "gt-react";
import {
  ArrowDownToLineIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CircleDotIcon,
  CloudDownloadIcon,
  CloudIcon,
  CloudUploadIcon,
  CopyIcon,
  EllipsisIcon,
  GitBranchIcon,
  GitBranchPlusIcon,
  MinusIcon,
  PlusIcon,
  TagIcon,
  UserIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { PierreEntryIcon } from "~/components/chat/PierreEntryIcon";
import { Button } from "~/components/ui/button";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from "~/components/ui/menu";
import { RefreshIcon } from "~/components/ui/refresh-icon";
import { Spinner } from "~/components/ui/spinner";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { useRenderedAppearance } from "~/hooks/useTheme";
import { cn } from "~/lib/utils";
import { formatDateTimeTimestamp } from "~/timestampFormat";
import { layoutCommitGraph, type CommitGraphRow } from "./commitGraphLayout";
import {
  COMMIT_GRAPH_LANE_WIDTH,
  COMMIT_GRAPH_PADDING_X,
  CommitGraphSvg,
  getCommitGraphWidth,
} from "./CommitGraphSvg";
import {
  isSameDiffTarget,
  splitFilePath,
  type SourceControlBranchOption,
  type SourceControlCommitEntry,
  type SourceControlCommitFile,
  type SourceControlCommitRef,
  type SourceControlDiffTarget,
  type SourceControlGraphScope,
} from "./sourceControlTypes";

function getCommitFileStatusVisual(status: SourceControlCommitFile["status"]): {
  readonly letter: string;
  readonly className: string;
} {
  switch (status) {
    case "added":
      return { letter: "A", className: "text-success-foreground" };
    case "modified":
      return { letter: "M", className: "text-warning-foreground" };
    case "deleted":
      return { letter: "D", className: "text-destructive-foreground" };
    case "renamed":
      return { letter: "R", className: "text-info-foreground" };
    case "copied":
      return { letter: "C", className: "text-info-foreground" };
    case "typechange":
      return { letter: "T", className: "text-info-foreground" };
  }
}

function filterDisplayRefs(
  refs: ReadonlyArray<SourceControlCommitRef>,
): ReadonlyArray<SourceControlCommitRef> {
  const hasCurrentLocal = refs.some((ref) => ref.kind === "local" && ref.isCurrent);
  const ordered = refs.filter((ref) => !(ref.kind === "head" && hasCurrentLocal));
  return [...ordered].sort((a, b) => {
    const rank = (ref: SourceControlCommitRef): number => {
      if (ref.isCurrent || ref.kind === "head") return 0;
      if (ref.kind === "remote") return 1;
      if (ref.kind === "local") return 2;
      return 3;
    };
    return rank(a) - rank(b);
  });
}

function CommitRefBadge({ refItem }: { readonly refItem: SourceControlCommitRef }) {
  if (refItem.isCurrent || refItem.kind === "head") {
    return (
      <span
        dir="ltr"
        className="inline-flex h-4.5 max-w-32 shrink-0 items-center gap-1 rounded-sm border border-info/35 bg-info/15 px-1.5 text-3xs font-medium text-info-foreground"
      >
        <CircleDotIcon className="size-2.5 shrink-0" />
        <span className="truncate">{refItem.name}</span>
      </span>
    );
  }

  if (refItem.kind === "remote") {
    return (
      <span
        dir="ltr"
        className="inline-flex h-4.5 max-w-28 shrink-0 items-center gap-1 rounded-sm border border-warning/35 bg-warning/15 px-1.5 text-3xs font-medium text-warning-foreground"
      >
        <CloudIcon className="size-2.5 shrink-0" />
        <span className="truncate">{refItem.name}</span>
      </span>
    );
  }

  if (refItem.kind === "tag") {
    return (
      <span
        dir="ltr"
        className="inline-flex h-4.5 max-w-24 shrink-0 items-center gap-1 rounded-sm border border-border bg-secondary px-1.5 text-3xs font-medium text-secondary-foreground"
      >
        <TagIcon className="size-2.5 shrink-0" />
        <span className="truncate">{refItem.name}</span>
      </span>
    );
  }

  return (
    <span
      dir="ltr"
      className="inline-flex h-4.5 max-w-24 shrink-0 items-center gap-1 rounded-sm border border-border/80 bg-muted px-1.5 text-3xs font-medium text-muted-foreground"
    >
      <span className="truncate">{refItem.name}</span>
    </span>
  );
}

function ToolbarIconButton({
  label,
  badgeCount,
  disabled,
  onClick,
  children,
}: {
  readonly label: string;
  readonly badgeCount?: number | undefined;
  readonly disabled?: boolean | undefined;
  readonly onClick?: (() => void) | undefined;
  readonly children: ReactNode;
}) {
  const hasBadge = badgeCount !== undefined && badgeCount > 0;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            size={hasBadge ? "micro" : "icon-micro"}
            variant="ghost-muted"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
          />
        }
      >
        {children}
        {hasBadge ? (
          <span className="font-mono text-3xs font-semibold text-foreground tabular-nums">
            {badgeCount}
          </span>
        ) : null}
      </TooltipTrigger>
      <TooltipPopup side="bottom">{label}</TooltipPopup>
    </Tooltip>
  );
}

function ExpandedCommitInspector({
  row,
  files,
  isLoadingFiles,
  selectedDiffTarget,
  theme,
  onSelectCommitFile,
}: {
  readonly row: CommitGraphRow;
  readonly files: ReadonlyArray<SourceControlCommitFile> | undefined;
  readonly isLoadingFiles: boolean;
  readonly selectedDiffTarget: SourceControlDiffTarget | null;
  readonly theme: "light" | "dark";
  readonly onSelectCommitFile?:
    | ((commit: SourceControlCommitEntry, file: SourceControlCommitFile) => void)
    | undefined;
}) {
  const gt = useGT();
  const [copiedSha, setCopiedSha] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const { commit } = row;
  const railWidth = getCommitGraphWidth(Math.max(row.maxLanes, 1));
  const formattedDate = formatDateTimeTimestamp(commit.authorDate, "locale");

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears clipboard confirmation timer on unmount
  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        globalThis.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  const handleCopySha = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard
      .writeText(commit.sha)
      .then(() => {
        if (copyTimerRef.current !== null) {
          globalThis.clearTimeout(copyTimerRef.current);
        }
        setCopiedSha(true);
        copyTimerRef.current = globalThis.setTimeout(() => {
          copyTimerRef.current = null;
          setCopiedSha(false);
        }, 1500);
      })
      .catch(() => {});
  };

  return (
    <div className="relative flex bg-muted/35 ps-0.5">
      {/* Keep vertical graph rails unbroken beside the expanded commit details */}
      <div className="relative shrink-0" style={{ width: railWidth }}>
        {row.outgoingLanes.length > 0 ? (
          <svg
            aria-hidden="true"
            className="absolute inset-0 size-full overflow-visible"
            preserveAspectRatio="none"
            viewBox={`0 0 ${railWidth} 100`}
          >
            {row.outgoingLanes.map((laneEndpoint) => {
              const x = COMMIT_GRAPH_PADDING_X + laneEndpoint.lane * COMMIT_GRAPH_LANE_WIDTH;
              return (
                <line
                  key={laneEndpoint.lane}
                  x1={x}
                  y1={0}
                  x2={x}
                  y2={100}
                  stroke={laneEndpoint.color}
                  strokeWidth={1.75}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>
        ) : null}
      </div>

      <div className="min-w-0 flex-1 border-y border-border/60 py-2 pe-2.5 ps-1">
        <div className="flex flex-col gap-1.5">
          <div dir="auto" className="text-xs font-medium text-foreground">
            {commit.subject}
          </div>

          {commit.body.trim().length > 0 ? (
            <p
              dir="auto"
              className="whitespace-pre-wrap text-2xs leading-relaxed text-muted-foreground"
            >
              {commit.body.trim()}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-2xs text-muted-foreground">
            <span className="inline-flex min-w-0 items-center gap-1">
              <UserIcon className="size-3 shrink-0" />
              <span className="truncate">{commit.authorName}</span>
            </span>
            {formattedDate ? <span className="tabular-nums">{formattedDate}</span> : null}
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    onClick={handleCopySha}
                    aria-label={gt`Copy commit SHA`}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-sm bg-muted px-1 py-0.5 font-mono text-3xs text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  />
                }
              >
                <span dir="ltr">{commit.shortSha}</span>
                {copiedSha ? (
                  <CheckIcon className="size-2.5 text-success-foreground" />
                ) : (
                  <CopyIcon className="size-2.5 text-muted-foreground" />
                )}
              </TooltipTrigger>
              <TooltipPopup side="top">{copiedSha ? gt`Copied full SHA` : commit.sha}</TooltipPopup>
            </Tooltip>
          </div>
        </div>

        <div className="mt-2 border-t border-border/50 pt-1.5">
          {isLoadingFiles ? (
            <div className="flex items-center gap-1.5 py-1 text-2xs text-muted-foreground">
              <Spinner size="xs" />
              <T>Loading changed files...</T>
            </div>
          ) : files && files.length > 0 ? (
            <div className="flex flex-col gap-0.5">
              {files.map((file) => {
                const { basename, directory } = splitFilePath(file.path);
                const visual = getCommitFileStatusVisual(file.status);
                const diffTarget: SourceControlDiffTarget = {
                  kind: "commit",
                  commitSha: commit.sha,
                  shortSha: commit.shortSha,
                  subject: commit.subject,
                  path: file.path,
                  oldPath: file.oldPath,
                  status: file.status,
                };
                const isFileSelected = isSameDiffTarget(selectedDiffTarget, diffTarget);

                return (
                  <Tooltip key={`${commit.sha}:${file.path}`}>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          onClick={() => onSelectCommitFile?.(commit, file)}
                          className={cn(
                            "flex h-6 w-full cursor-pointer items-center gap-1.5 rounded-sm px-1.5 text-left text-2xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                            isFileSelected
                              ? "bg-accent text-accent-foreground"
                              : "hover:bg-accent/60",
                          )}
                        />
                      }
                    >
                      <PierreEntryIcon
                        pathValue={file.path}
                        kind="file"
                        theme={theme}
                        className="size-3.5 shrink-0"
                      />
                      <span dir="ltr" className="shrink-0 truncate font-medium text-foreground">
                        {basename}
                      </span>
                      {directory ? (
                        <span dir="ltr" className="min-w-0 flex-1 truncate text-muted-foreground">
                          {directory}
                        </span>
                      ) : (
                        <span className="flex-1" />
                      )}
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-3xs tabular-nums">
                        {file.insertions > 0 ? (
                          <span className="text-diff-addition-foreground">+{file.insertions}</span>
                        ) : null}
                        {file.deletions > 0 ? (
                          <span className="text-diff-deletion-foreground">-{file.deletions}</span>
                        ) : null}
                      </span>
                      <span
                        className={cn(
                          "w-3.5 shrink-0 text-center font-mono text-3xs font-semibold",
                          visual.className,
                        )}
                      >
                        {visual.letter}
                      </span>
                    </TooltipTrigger>
                    <TooltipPopup side="right" variant="path">
                      {file.oldPath ? `${file.oldPath} -> ${file.path}` : file.path}
                    </TooltipPopup>
                  </Tooltip>
                );
              })}
            </div>
          ) : files ? (
            <div className="py-1 text-2xs text-muted-foreground">
              <T>No changed files recorded</T>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export interface CommitGraphSectionProps {
  readonly commits: ReadonlyArray<SourceControlCommitEntry>;
  readonly headSha: string | null;
  readonly branch: string | null;
  readonly upstream: string | null;
  readonly aheadCount: number;
  readonly behindCount: number;
  readonly graphScope: SourceControlGraphScope;
  readonly selectedBranch?: string | null | undefined;
  readonly branches?: ReadonlyArray<SourceControlBranchOption> | undefined;
  readonly isLoading?: boolean | undefined;
  readonly isSyncing?: boolean | undefined;
  readonly isFiltered?: boolean | undefined;
  readonly hasMore?: boolean | undefined;
  readonly isLoadingMore?: boolean | undefined;
  readonly expandedCommitSha?: string | null | undefined;
  readonly commitFilesBySha?:
    | Readonly<Record<string, ReadonlyArray<SourceControlCommitFile>>>
    | undefined;
  readonly loadingCommitFilesSha?: string | null | undefined;
  readonly selectedDiffTarget?: SourceControlDiffTarget | null | undefined;
  readonly onScopeChange?:
    | ((scope: SourceControlGraphScope, branchName?: string) => void)
    | undefined;
  readonly onPull?: (() => void) | undefined;
  readonly onFetch?: (() => void) | undefined;
  readonly onFetchPrune?: (() => void) | undefined;
  readonly onPush?: (() => void) | undefined;
  readonly onRefresh?: (() => void) | undefined;
  readonly onLoadMore?: (() => void) | undefined;
  readonly onToggleCommit?: ((commit: SourceControlCommitEntry) => void) | undefined;
  readonly onSelectCommitFile?:
    | ((commit: SourceControlCommitEntry, file: SourceControlCommitFile) => void)
    | undefined;
  readonly onOpenCreateBranch?: (() => void) | undefined;
  readonly onOpenSwitchBranch?: (() => void) | undefined;
  readonly onStageAll?: (() => void) | undefined;
  readonly onUnstageAll?: (() => void) | undefined;
}

export function CommitGraphSection({
  commits,
  headSha,
  branch,
  upstream,
  aheadCount,
  behindCount,
  graphScope,
  selectedBranch = null,
  branches = [],
  isLoading = false,
  isSyncing = false,
  isFiltered = false,
  hasMore = false,
  isLoadingMore = false,
  expandedCommitSha,
  commitFilesBySha = {},
  loadingCommitFilesSha = null,
  selectedDiffTarget = null,
  onScopeChange,
  onPull,
  onFetch,
  onFetchPrune,
  onPush,
  onRefresh,
  onLoadMore,
  onToggleCommit,
  onSelectCommitFile,
  onOpenCreateBranch,
  onOpenSwitchBranch,
  onStageAll,
  onUnstageAll,
}: CommitGraphSectionProps) {
  const gt = useGT();
  const theme = useRenderedAppearance();
  const [expanded, setExpanded] = useState(true);
  const [internalExpandedSha, setInternalExpandedSha] = useState<string | null>(null);
  const [highlightedSha, setHighlightedSha] = useState<string | null>(null);
  const headRowRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollRef = useRef(false);
  const highlightTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- scrolls newly mounted HEAD row into view after expanding a collapsed graph
  useEffect(() => {
    if (!expanded || !pendingScrollRef.current) return;
    pendingScrollRef.current = false;
    headRowRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [expanded]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears HEAD highlight timer on unmount
  useEffect(
    () => () => {
      if (highlightTimerRef.current !== null) {
        globalThis.clearTimeout(highlightTimerRef.current);
      }
    },
    [],
  );

  const activeExpandedSha =
    expandedCommitSha !== undefined ? expandedCommitSha : internalExpandedSha;

  const rows = layoutCommitGraph(commits, headSha, { isFiltered });

  const localBranches = branches.filter((item) => !item.isRemote);
  const remoteBranches = branches.filter((item) => item.isRemote);

  const scopeButtonLabel =
    graphScope === "auto"
      ? gt({ context: "git graph scope option, automatic" })`Auto`
      : graphScope === "all"
        ? gt({ context: "git graph scope option, all branches" })`All`
        : graphScope === "current"
          ? gt({ context: "git graph scope option, current branch" })`Current`
          : (selectedBranch ?? branch ?? gt({ context: "git branch fallback label" })`Branch`);

  const handleToggleRow = (commit: SourceControlCommitEntry) => {
    if (expandedCommitSha === undefined) {
      setInternalExpandedSha((prev) => (prev === commit.sha ? null : commit.sha));
    }
    onToggleCommit?.(commit);
  };

  const handleJumpToHead = () => {
    const headRow = rows.find((item) => item.isHead);
    if (!headRow) return;
    if (!expanded) {
      pendingScrollRef.current = true;
      setExpanded(true);
    } else {
      headRowRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    if (highlightTimerRef.current !== null) {
      globalThis.clearTimeout(highlightTimerRef.current);
    }
    setHighlightedSha(headRow.commit.sha);
    highlightTimerRef.current = globalThis.setTimeout(() => {
      highlightTimerRef.current = null;
      setHighlightedSha((current) => (current === headRow.commit.sha ? null : current));
    }, 1200);
  };

  const pushLabel = upstream
    ? gt({ context: "verb, git push to remote" })`Push`
    : gt`Publish Branch`;

  const hasMoreActions = Boolean(
    onOpenCreateBranch || onOpenSwitchBranch || onFetchPrune || onStageAll || onUnstageAll,
  );

  return (
    <section
      aria-label={gt({ context: "section heading, git commit graph" })`Graph`}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex h-7 shrink-0 items-center gap-1 border-b border-border/60 px-2 select-none">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
          className="flex min-w-0 items-center gap-1 rounded-sm py-0.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {expanded ? (
            <ChevronDownIcon className="size-3.5 shrink-0" />
          ) : (
            <ChevronRightIcon className="size-3.5 shrink-0" />
          )}
          <span>
            <T context="section heading, git commit graph">Graph</T>
          </span>
        </button>

        <div className="ms-auto flex min-w-0 items-center gap-0.5">
          <Menu>
            <Tooltip>
              <TooltipTrigger
                render={
                  <MenuTrigger
                    render={
                      <Button
                        size="micro"
                        variant="ghost-muted"
                        className="max-w-28"
                        aria-label={gt`Graph branch scope`}
                      />
                    }
                  />
                }
              >
                <GitBranchIcon />
                <span dir="ltr" className="truncate">
                  {scopeButtonLabel}
                </span>
              </TooltipTrigger>
              <TooltipPopup side="bottom">{gt`Select commits shown in graph`}</TooltipPopup>
            </Tooltip>

            <MenuPopup align="end" side="bottom">
              <MenuGroup>
                <MenuGroupLabel>
                  <T>Graph Scope</T>
                </MenuGroupLabel>
                <MenuItem onClick={() => onScopeChange?.("auto")}>
                  <CheckIcon className={cn(graphScope !== "auto" && "opacity-0")} />
                  <T context="git graph scope option, automatic">Auto</T>
                </MenuItem>
                <MenuItem onClick={() => onScopeChange?.("all")}>
                  <CheckIcon className={cn(graphScope !== "all" && "opacity-0")} />
                  <T>All branches</T>
                </MenuItem>
                <MenuItem onClick={() => onScopeChange?.("current")}>
                  <CheckIcon className={cn(graphScope !== "current" && "opacity-0")} />
                  <T>Current branch</T>
                </MenuItem>
              </MenuGroup>

              {localBranches.length > 0 ? (
                <>
                  <MenuSeparator />
                  <MenuGroup>
                    <MenuGroupLabel>
                      <T>Local Branches</T>
                    </MenuGroupLabel>
                    {localBranches.map((item) => (
                      <MenuItem
                        key={`local:${item.name}`}
                        onClick={() => onScopeChange?.("branch", item.name)}
                      >
                        <CheckIcon
                          className={cn(
                            !(graphScope === "branch" && selectedBranch === item.name) &&
                              "opacity-0",
                          )}
                        />
                        <span dir="ltr" className="truncate">
                          {item.name}
                        </span>
                      </MenuItem>
                    ))}
                  </MenuGroup>
                </>
              ) : null}

              {remoteBranches.length > 0 ? (
                <>
                  <MenuSeparator />
                  <MenuGroup>
                    <MenuGroupLabel>
                      <T>Remote Branches</T>
                    </MenuGroupLabel>
                    {remoteBranches.map((item) => (
                      <MenuItem
                        key={`remote:${item.name}`}
                        onClick={() => onScopeChange?.("branch", item.name)}
                      >
                        <CheckIcon
                          className={cn(
                            !(graphScope === "branch" && selectedBranch === item.name) &&
                              "opacity-0",
                          )}
                        />
                        <CloudIcon className="size-3.5 text-warning-foreground" />
                        <span dir="ltr" className="truncate">
                          {item.name}
                        </span>
                      </MenuItem>
                    ))}
                  </MenuGroup>
                </>
              ) : null}
            </MenuPopup>
          </Menu>

          <ToolbarIconButton
            label={gt`Jump to HEAD`}
            disabled={!rows.some((row) => row.isHead)}
            onClick={handleJumpToHead}
          >
            <CircleDotIcon />
          </ToolbarIconButton>

          {onPull ? (
            <ToolbarIconButton
              label={gt({ context: "verb, git pull from remote" })`Pull`}
              badgeCount={behindCount}
              disabled={isSyncing}
              onClick={onPull}
            >
              <ArrowDownToLineIcon />
            </ToolbarIconButton>
          ) : null}

          {onFetch ? (
            <ToolbarIconButton
              label={gt({ context: "verb, git fetch from remote" })`Fetch`}
              disabled={isSyncing}
              onClick={onFetch}
            >
              <CloudDownloadIcon />
            </ToolbarIconButton>
          ) : null}

          {onPush ? (
            <ToolbarIconButton
              label={pushLabel}
              badgeCount={aheadCount}
              disabled={isSyncing}
              onClick={onPush}
            >
              <CloudUploadIcon />
            </ToolbarIconButton>
          ) : null}

          {onRefresh ? (
            <ToolbarIconButton
              label={gt({ context: "verb, reload source control state" })`Refresh`}
              disabled={isLoading}
              onClick={onRefresh}
            >
              <RefreshIcon refreshing={isLoading} />
            </ToolbarIconButton>
          ) : null}

          {hasMoreActions ? (
            <Menu>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <MenuTrigger
                      render={
                        <Button
                          size="icon-micro"
                          variant="ghost-muted"
                          aria-label={gt`More source control actions`}
                        />
                      }
                    />
                  }
                >
                  <EllipsisIcon />
                </TooltipTrigger>
                <TooltipPopup side="bottom">{gt`More Actions`}</TooltipPopup>
              </Tooltip>

              <MenuPopup align="end" side="bottom">
                {onOpenCreateBranch ? (
                  <MenuItem onClick={onOpenCreateBranch}>
                    <GitBranchPlusIcon />
                    <T>Create Branch...</T>
                  </MenuItem>
                ) : null}
                {onOpenSwitchBranch ? (
                  <MenuItem onClick={onOpenSwitchBranch}>
                    <GitBranchIcon />
                    <T>Switch Branch...</T>
                  </MenuItem>
                ) : null}
                {onFetchPrune ? (
                  <MenuItem onClick={onFetchPrune}>
                    <CloudDownloadIcon />
                    <T>Fetch All (Prune)</T>
                  </MenuItem>
                ) : null}
                {(onOpenCreateBranch || onOpenSwitchBranch || onFetchPrune) &&
                (onStageAll || onUnstageAll) ? (
                  <MenuSeparator />
                ) : null}
                {onStageAll ? (
                  <MenuItem onClick={onStageAll}>
                    <PlusIcon />
                    <T>Stage All</T>
                  </MenuItem>
                ) : null}
                {onUnstageAll ? (
                  <MenuItem onClick={onUnstageAll}>
                    <MinusIcon />
                    <T>Unstage All</T>
                  </MenuItem>
                ) : null}
              </MenuPopup>
            </Menu>
          ) : null}
        </div>
      </div>

      {expanded ? (
        <div className="flex flex-col">
          {rows.length === 0 ? (
            <div className="flex items-center gap-2 px-3 py-4 text-xs text-muted-foreground">
              {isLoading ? (
                <>
                  <Spinner size="xs" />
                  <T>Loading commit history...</T>
                </>
              ) : isFiltered ? (
                <T>No matching commits</T>
              ) : (
                <T>No commits to display</T>
              )}
            </div>
          ) : (
            rows.map((row) => {
              const { commit } = row;
              const isExpandedRow = activeExpandedSha === commit.sha;
              const isHighlighted = highlightedSha === commit.sha;
              const displayRefs = filterDisplayRefs(commit.refs);
              const visibleRefs = displayRefs.slice(0, 2);
              const overflowRefs = displayRefs.slice(2);
              const formattedDate = formatDateTimeTimestamp(commit.authorDate, "locale");

              return (
                <div
                  key={commit.sha}
                  ref={row.isHead ? headRowRef : undefined}
                  className="flex flex-col"
                >
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          aria-expanded={isExpandedRow}
                          onClick={() => handleToggleRow(commit)}
                          className={cn(
                            "flex h-7 w-full cursor-pointer items-center gap-1.5 pe-2 ps-0.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                            isHighlighted
                              ? "bg-info/15"
                              : isExpandedRow
                                ? "bg-accent/70"
                                : "hover:bg-accent/50",
                          )}
                        />
                      }
                    >
                      <CommitGraphSvg row={row} />

                      <span
                        dir="auto"
                        className={cn(
                          "min-w-0 flex-1 truncate text-xs",
                          row.isHead ? "font-semibold text-foreground" : "text-foreground/90",
                        )}
                      >
                        {commit.subject}
                      </span>

                      {visibleRefs.length > 0 ? (
                        <span className="flex shrink-0 items-center gap-1">
                          {visibleRefs.map((refItem) => (
                            <CommitRefBadge
                              key={`${refItem.kind}:${refItem.name}`}
                              refItem={refItem}
                            />
                          ))}
                          {overflowRefs.length > 0 ? (
                            <span className="inline-flex h-4.5 shrink-0 items-center rounded-sm bg-muted px-1 font-mono text-3xs text-muted-foreground tabular-nums">
                              +{overflowRefs.length}
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                    </TooltipTrigger>
                    <TooltipPopup side="right">
                      <div className="flex flex-col gap-1">
                        <div dir="auto" className="font-medium text-foreground">
                          {commit.subject}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-2xs text-muted-foreground">
                          <span>{commit.authorName}</span>
                          {formattedDate ? <span>{formattedDate}</span> : null}
                          <span dir="ltr" className="font-mono text-foreground/80">
                            {commit.shortSha}
                          </span>
                        </div>
                        {overflowRefs.length > 0 ? (
                          <div dir="ltr" className="font-mono text-3xs text-muted-foreground">
                            {displayRefs.map((item) => item.name).join(", ")}
                          </div>
                        ) : null}
                      </div>
                    </TooltipPopup>
                  </Tooltip>

                  {isExpandedRow ? (
                    <ExpandedCommitInspector
                      row={row}
                      files={commitFilesBySha[commit.sha]}
                      isLoadingFiles={loadingCommitFilesSha === commit.sha}
                      selectedDiffTarget={selectedDiffTarget}
                      theme={theme}
                      onSelectCommitFile={onSelectCommitFile}
                    />
                  ) : null}
                </div>
              );
            })
          )}

          {hasMore && onLoadMore ? (
            <div className="px-3 py-2">
              <Button
                className="w-full"
                variant="ghost"
                size="xs"
                disabled={isLoadingMore}
                onClick={onLoadMore}
              >
                {isLoadingMore ? <Spinner size="xs" /> : null}
                <T>Load more commits</T>
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
