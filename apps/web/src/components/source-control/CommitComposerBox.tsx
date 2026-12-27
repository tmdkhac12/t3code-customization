import { T, part, plural, useGT } from "gt-react";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  ChevronDownIcon,
  CloudUploadIcon,
  HistoryIcon,
  RefreshCwIcon,
} from "lucide-react";
import { useState, type KeyboardEvent } from "react";

import { Button } from "~/components/ui/button";
import { Group, GroupSeparator } from "~/components/ui/group";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "~/components/ui/menu";
import { Spinner } from "~/components/ui/spinner";
import { Textarea } from "~/components/ui/textarea";
import { isMacPlatform } from "~/lib/utils";
import type { SourceControlCommitMode } from "./sourceControlTypes";

export interface CommitComposerBoxProps {
  readonly branch: string | null;
  readonly upstream: string | null;
  readonly isDetached?: boolean | undefined;
  readonly stagedCount: number;
  readonly unstagedCount: number;
  readonly conflictsCount?: number | undefined;
  readonly aheadCount: number;
  readonly behindCount: number;
  readonly isCommitting?: boolean | undefined;
  readonly isSyncing?: boolean | undefined;
  readonly message?: string | undefined;
  readonly onMessageChange?: ((nextMessage: string) => void) | undefined;
  readonly onCommit: (
    message: string,
    mode: SourceControlCommitMode,
  ) => boolean | void | Promise<boolean | void>;
  readonly onSync?: (() => void) | undefined;
  readonly onPublishBranch?: (() => void) | undefined;
}

export function CommitComposerBox({
  branch,
  upstream,
  isDetached = false,
  stagedCount,
  unstagedCount,
  conflictsCount = 0,
  aheadCount,
  behindCount,
  isCommitting = false,
  isSyncing = false,
  message,
  onMessageChange,
  onCommit,
  onSync,
  onPublishBranch,
}: CommitComposerBoxProps) {
  const gt = useGT();
  const [internalMessage, setInternalMessage] = useState("");
  const [commitMode, setCommitMode] = useState<SourceControlCommitMode>("commit");

  const draft = message ?? internalMessage;
  const updateDraft = (next: string) => {
    if (message === undefined) {
      setInternalMessage(next);
    }
    onMessageChange?.(next);
  };

  const platform = typeof navigator !== "undefined" ? navigator.platform : "";
  const shortcut = isMacPlatform(platform) ? "Cmd+Enter" : "Ctrl+Enter";

  const placeholder = branch
    ? gt`Message (${{ shortcut }} to commit on "${{ branch }}")`
    : gt`Message (${{ shortcut }} to commit)`;

  const trimmedDraft = draft.trim();
  const hasConflicts = conflictsCount > 0;
  const hasAnyChanges = stagedCount > 0 || unstagedCount > 0;
  const needsPublish = !isDetached && branch !== null && upstream === null;
  const hasAheadBehind = aheadCount > 0 || behindCount > 0;
  const showSyncAction =
    trimmedDraft.length === 0 &&
    !hasConflicts &&
    !hasAnyChanges &&
    !isDetached &&
    ((hasAheadBehind && onSync !== undefined) ||
      (needsPublish && (onPublishBranch !== undefined || onSync !== undefined)));

  const effectiveMode: SourceControlCommitMode =
    isDetached && commitMode === "commit-and-push" ? "commit" : commitMode;

  const canRunMode = (mode: SourceControlCommitMode): boolean => {
    if (isCommitting || hasConflicts) return false;
    if (mode === "commit-and-push" && isDetached) return false;
    if (mode === "amend") return trimmedDraft.length > 0 || hasAnyChanges;
    return trimmedDraft.length > 0 && hasAnyChanges;
  };

  const canCommit = canRunMode(effectiveMode);

  const submitCommit = async (mode: SourceControlCommitMode) => {
    if (!canRunMode(mode)) return;
    const trimmed = draft.trim();
    const result = await Promise.resolve()
      .then(() => onCommit(trimmed, mode))
      .catch(() => false);
    if (result !== false) {
      updateDraft("");
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      void submitCommit(effectiveMode);
    }
  };

  const primaryLabel =
    effectiveMode === "commit-and-push" ? (
      <T>Commit &amp; Push</T>
    ) : effectiveMode === "amend" ? (
      <T>Commit (Amend)</T>
    ) : (
      <T context="verb, create a git commit">Commit</T>
    );

  const statusHint = hasConflicts
    ? gt`${plural(
        { count: conflictsCount },
        {
          one: part`Resolve ${{ count: conflictsCount }} merge conflict before committing`,
          other: part`Resolve ${{ count: conflictsCount }} merge conflicts before committing`,
        },
      )}`
    : stagedCount > 0
      ? gt`${plural(
          { count: stagedCount },
          {
            one: part`${{ count: stagedCount }} staged change ready to commit`,
            other: part`${{ count: stagedCount }} staged changes ready to commit`,
          },
        )}`
      : unstagedCount > 0
        ? gt`No staged changes. Committing will stage all.`
        : aheadCount > 0 || behindCount > 0
          ? gt`Working tree clean`
          : gt`No pending changes`;

  return (
    <div className="flex flex-col gap-2 border-b border-border/70 px-3 py-2.5">
      <Textarea
        aria-label={gt`Commit message`}
        placeholder={placeholder}
        rows={2}
        size="sm"
        value={draft}
        disabled={isCommitting}
        onChange={(event) => updateDraft(event.target.value)}
        onKeyDown={handleKeyDown}
      />

      {showSyncAction ? (
        <div className="flex w-full">
          <Button
            className="w-full"
            variant="default"
            size="sm"
            disabled={isSyncing}
            onClick={() => {
              if (needsPublish) {
                (onPublishBranch ?? onSync)?.();
              } else {
                onSync?.();
              }
            }}
          >
            {isSyncing ? (
              <Spinner size="xs" />
            ) : needsPublish ? (
              <CloudUploadIcon className="size-3.5" />
            ) : (
              <RefreshCwIcon className="size-3.5" />
            )}
            {needsPublish ? (
              <T>Publish Branch</T>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <T>Sync Changes</T>
                <span className="inline-flex items-center gap-1 tabular-nums opacity-90">
                  {behindCount > 0 ? (
                    <span className="inline-flex items-center gap-0.5">
                      <ArrowDownIcon className="size-3" />
                      {behindCount}
                    </span>
                  ) : null}
                  {aheadCount > 0 ? (
                    <span className="inline-flex items-center gap-0.5">
                      <ArrowUpIcon className="size-3" />
                      {aheadCount}
                    </span>
                  ) : null}
                </span>
              </span>
            )}
          </Button>
        </div>
      ) : (
        <Group className="w-full">
          <Button
            className="flex-1"
            variant="default"
            size="sm"
            disabled={!canCommit}
            onClick={() => void submitCommit(effectiveMode)}
          >
            {isCommitting ? <Spinner size="xs" /> : <CheckIcon className="size-3.5" />}
            {primaryLabel}
          </Button>
          <GroupSeparator />
          <Menu>
            <MenuTrigger
              render={
                <Button
                  variant="default"
                  size="icon-sm"
                  disabled={isCommitting || hasConflicts}
                  aria-label={gt`Commit options`}
                />
              }
            >
              <ChevronDownIcon className="size-3.5" />
            </MenuTrigger>
            <MenuPopup align="end" side="bottom">
              <MenuItem
                disabled={!canRunMode("commit")}
                onClick={() => {
                  setCommitMode("commit");
                  void submitCommit("commit");
                }}
              >
                <CheckIcon />
                <T context="verb, create a git commit">Commit</T>
              </MenuItem>
              <MenuItem
                disabled={!canRunMode("commit-and-push")}
                onClick={() => {
                  setCommitMode("commit-and-push");
                  void submitCommit("commit-and-push");
                }}
              >
                <CloudUploadIcon />
                <T>Commit &amp; Push</T>
              </MenuItem>
              <MenuItem
                disabled={!canRunMode("amend")}
                onClick={() => {
                  setCommitMode("amend");
                  void submitCommit("amend");
                }}
              >
                <HistoryIcon />
                <T>Commit (Amend)</T>
              </MenuItem>
            </MenuPopup>
          </Menu>
        </Group>
      )}

      <div className="flex items-center justify-between gap-2 text-2xs text-muted-foreground">
        <span
          className={
            hasConflicts ? "min-w-0 truncate text-destructive-foreground" : "min-w-0 truncate"
          }
        >
          {statusHint}
        </span>
        {!showSyncAction && (aheadCount > 0 || behindCount > 0) ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 font-mono tabular-nums">
            {behindCount > 0 ? (
              <span className="inline-flex items-center gap-0.5">
                <ArrowDownIcon className="size-2.5" />
                {behindCount}
              </span>
            ) : null}
            {aheadCount > 0 ? (
              <span className="inline-flex items-center gap-0.5">
                <ArrowUpIcon className="size-2.5" />
                {aheadCount}
              </span>
            ) : null}
          </span>
        ) : null}
      </div>
    </div>
  );
}
