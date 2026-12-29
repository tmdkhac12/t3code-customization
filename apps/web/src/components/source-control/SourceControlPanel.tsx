import { RegistryContext } from "@effect/atom-react";
import { errorDisplayMessage, thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { AuthSourceControlWriteScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type {
  SourceControlFileDiffScope,
  VcsGetCommitGraphInput,
  VcsGetFileDiffInput,
} from "@t3tools/contracts/git";
import { msg, T, useGT, useMessages } from "gt-react";
import { GitBranchIcon } from "lucide-react";
import { useContext, useEffect, useRef, useState } from "react";

import { stackedThreadToast, toastManager } from "~/components/ui/toast";
import { randomUUID } from "~/lib/utils";
import { useEnvironmentQuery } from "~/state/query";
import { readEnvironmentScope, useEnvironmentScope } from "~/state/session";
import { sourceControlEnvironment } from "~/state/sourceControl";
import {
  useGitStackedAction,
  useVcsInitAction,
  useVcsPullAction,
} from "~/state/sourceControlActions";
import { useAtomCommand } from "~/state/use-atom-command";
import { vcsEnvironment } from "~/state/vcs";
import { SourceControlView } from "./SourceControlView";
import type {
  SourceControlBranchOption,
  SourceControlCommitEntry,
  SourceControlCommitFile,
  SourceControlCommitMode,
  SourceControlDiffContent,
  SourceControlDiffTarget,
  SourceControlGraphScope,
  SourceControlState,
} from "./sourceControlTypes";

const COMMIT_GRAPH_PAGE_SIZE = 50;
const BRANCH_LIST_LIMIT = 100;

const EMPTY_COMMITS: ReadonlyArray<SourceControlCommitEntry> = [];
const EMPTY_BRANCHES: ReadonlyArray<SourceControlBranchOption> = [];
const EMPTY_COMMIT_FILES_BY_SHA: Readonly<Record<string, ReadonlyArray<SourceControlCommitFile>>> =
  {};

const DEFAULT_REPO_STATE: SourceControlState = {
  isGitRepo: true,
  branch: null,
  upstream: null,
  headSha: null,
  aheadCount: 0,
  behindCount: 0,
  isDetached: false,
  staged: [],
  unstaged: [],
  conflicts: [],
};

const DEFAULT_NON_REPO_STATE: SourceControlState = {
  ...DEFAULT_REPO_STATE,
  isGitRepo: false,
};

interface ExtraCommitsPage {
  readonly key: string;
  readonly commits: ReadonlyArray<SourceControlCommitEntry>;
  readonly hasMore: boolean;
}

export interface SourceControlPanelProps {
  readonly environmentId: EnvironmentId;
  readonly cwd: string | undefined;
  readonly isGitRepoHint?: boolean | undefined;
  readonly workspaceMutationId?: string | null | undefined;
}

function mapVcsRefToBranchOption(entry: {
  readonly name: string;
  readonly current: boolean;
  readonly isRemote?: boolean | undefined;
  readonly upstreamRef?: string | undefined;
  readonly worktreePath?: string | null | undefined;
}): SourceControlBranchOption {
  return {
    name: entry.name,
    isCurrent: entry.current,
    isRemote: entry.isRemote === true,
    upstream: entry.upstreamRef ?? null,
    worktreePath: entry.worktreePath ?? null,
  };
}

function diffScopeForTarget(target: SourceControlDiffTarget): SourceControlFileDiffScope {
  switch (target.kind) {
    case "staged":
      return "staged";
    case "untracked":
      return "untracked";
    case "commit":
      return "commit";
    case "unstaged":
    case "conflict":
      return "unstaged";
  }
}

export function SourceControlPanel({
  environmentId,
  cwd,
  isGitRepoHint = true,
  workspaceMutationId = null,
}: SourceControlPanelProps) {
  const gt = useGT();
  const messages = useMessages();
  const registry = useContext(RegistryContext);

  const normalizedCwd = cwd?.trim() ? cwd : null;
  const canWriteSourceControl = useEnvironmentScope(environmentId, AuthSourceControlWriteScope);

  const [graphScope, setGraphScope] = useState<SourceControlGraphScope>("auto");
  const [selectedGraphBranch, setSelectedGraphBranch] = useState<string | null>(null);
  const [expandedCommitSha, setExpandedCommitSha] = useState<string | null>(null);
  const [selectedDiffTarget, setSelectedDiffTarget] = useState<SourceControlDiffTarget | null>(
    null,
  );
  const [commitMessage, setCommitMessage] = useState("");
  const [extraCommitsPage, setExtraCommitsPage] = useState<ExtraCommitsPage | null>(null);
  const [loadingMoreGraphPageKey, setLoadingMoreGraphPageKey] = useState<string | null>(null);
  const [isCommitting, setIsCommitting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const loadMoreRequestIdRef = useRef(0);
  const activeGraphPageKeyRef = useRef("");

  const lastWorkspaceMutationRef = useRef<string | null | undefined>(workspaceMutationId);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- invalidates cached source control queries when workspace files change externally
  useEffect(() => {
    if (lastWorkspaceMutationRef.current === workspaceMutationId) return;
    lastWorkspaceMutationRef.current = workspaceMutationId;
    if (normalizedCwd === null || workspaceMutationId === null) return;
    sourceControlEnvironment.invalidate(registry, {
      environmentId,
      cwd: normalizedCwd,
    });
  }, [environmentId, normalizedCwd, registry, workspaceMutationId]);

  const stateQuery = useEnvironmentQuery(
    normalizedCwd !== null
      ? sourceControlEnvironment.state({
          environmentId,
          input: { cwd: normalizedCwd },
        })
      : null,
  );

  const resolvedState: SourceControlState =
    stateQuery.data ?? (isGitRepoHint ? DEFAULT_REPO_STATE : DEFAULT_NON_REPO_STATE);
  const isGitRepo = resolvedState.isGitRepo;

  const graphInput: VcsGetCommitGraphInput | null =
    normalizedCwd !== null && isGitRepo
      ? {
          cwd: normalizedCwd,
          limit: COMMIT_GRAPH_PAGE_SIZE,
          scope: graphScope,
          ...(graphScope === "branch" && selectedGraphBranch ? { ref: selectedGraphBranch } : {}),
        }
      : null;

  const commitGraphQuery = useEnvironmentQuery(
    graphInput !== null
      ? sourceControlEnvironment.commitGraph({
          environmentId,
          input: graphInput,
        })
      : null,
  );

  const refsQuery = useEnvironmentQuery(
    normalizedCwd !== null && isGitRepo
      ? vcsEnvironment.listRefs({
          environmentId,
          input: { cwd: normalizedCwd, limit: BRANCH_LIST_LIMIT },
        })
      : null,
  );

  const commitFilesQuery = useEnvironmentQuery(
    normalizedCwd !== null && isGitRepo && expandedCommitSha !== null
      ? sourceControlEnvironment.commitFiles({
          environmentId,
          input: { cwd: normalizedCwd, commitSha: expandedCommitSha },
        })
      : null,
  );

  const fileDiffInput: VcsGetFileDiffInput | null =
    normalizedCwd !== null && isGitRepo && selectedDiffTarget !== null
      ? {
          cwd: normalizedCwd,
          path: selectedDiffTarget.path,
          scope: diffScopeForTarget(selectedDiffTarget),
          ...(selectedDiffTarget.kind === "commit"
            ? { commitSha: selectedDiffTarget.commitSha }
            : {}),
        }
      : null;

  const fileDiffQuery = useEnvironmentQuery(
    fileDiffInput !== null
      ? sourceControlEnvironment.fileDiff({
          environmentId,
          input: fileDiffInput,
        })
      : null,
  );

  const readCommitGraphCmd = useAtomCommand(sourceControlEnvironment.readCommitGraph, {
    reportFailure: false,
  });
  const stageFilesCmd = useAtomCommand(sourceControlEnvironment.stageFiles, {
    reportFailure: false,
  });
  const unstageFilesCmd = useAtomCommand(sourceControlEnvironment.unstageFiles, {
    reportFailure: false,
  });
  const discardFilesCmd = useAtomCommand(sourceControlEnvironment.discardFiles, {
    reportFailure: false,
  });
  const fetchCmd = useAtomCommand(sourceControlEnvironment.fetch, {
    reportFailure: false,
  });
  const commitCmd = useAtomCommand(sourceControlEnvironment.commit, {
    reportFailure: false,
  });
  const createRefCmd = useAtomCommand(vcsEnvironment.createRef, {
    reportFailure: false,
  });
  const switchRefCmd = useAtomCommand(vcsEnvironment.switchRef, {
    reportFailure: false,
  });
  const refreshVcsStatusCmd = useAtomCommand(vcsEnvironment.refreshStatus, {
    reportFailure: false,
  });

  const actionScope = { environmentId, cwd: normalizedCwd };
  const pullAction = useVcsPullAction(actionScope);
  const stackedAction = useGitStackedAction(actionScope);
  const initAction = useVcsInitAction(actionScope);

  const baseCommits = commitGraphQuery.data?.commits ?? EMPTY_COMMITS;
  const graphPageKey = `${environmentId}:${normalizedCwd ?? ""}:${graphScope}:${selectedGraphBranch ?? ""}:${commitGraphQuery.dataUpdatedAt}`;
  const isLoadingMoreCommits = loadingMoreGraphPageKey === graphPageKey;
  const activeExtraPage =
    extraCommitsPage !== null && extraCommitsPage.key === graphPageKey ? extraCommitsPage : null;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- invalidates in-flight load-more commit requests whenever the active commit graph page changes or unmounts
  useEffect(() => {
    if (activeGraphPageKeyRef.current !== graphPageKey) {
      activeGraphPageKeyRef.current = graphPageKey;
      loadMoreRequestIdRef.current += 1;
    }
    return () => {
      loadMoreRequestIdRef.current += 1;
    };
  }, [graphPageKey]);

  const seenCommitShas = new Set<string>();
  const commits: SourceControlCommitEntry[] = [];
  for (const entry of baseCommits) {
    if (!seenCommitShas.has(entry.sha)) {
      seenCommitShas.add(entry.sha);
      commits.push(entry);
    }
  }
  if (activeExtraPage) {
    for (const entry of activeExtraPage.commits) {
      if (!seenCommitShas.has(entry.sha)) {
        seenCommitShas.add(entry.sha);
        commits.push(entry);
      }
    }
  }

  const hasMoreCommits = activeExtraPage
    ? activeExtraPage.hasMore
    : (commitGraphQuery.data?.hasMore ?? false);

  const branches: ReadonlyArray<SourceControlBranchOption> = refsQuery.data
    ? refsQuery.data.refs.map(mapVcsRefToBranchOption)
    : EMPTY_BRANCHES;

  const commitFilesBySha: Readonly<Record<string, ReadonlyArray<SourceControlCommitFile>>> =
    expandedCommitSha !== null &&
    commitFilesQuery.data !== null &&
    commitFilesQuery.data.commitSha === expandedCommitSha
      ? { [expandedCommitSha]: commitFilesQuery.data.files }
      : EMPTY_COMMIT_FILES_BY_SHA;

  const loadingCommitFilesSha =
    expandedCommitSha !== null &&
    commitFilesQuery.isPending &&
    commitFilesQuery.data?.commitSha !== expandedCommitSha
      ? expandedCommitSha
      : null;

  const selectedDiffContent: SourceControlDiffContent | null =
    selectedDiffTarget === null
      ? null
      : {
          patch: fileDiffQuery.data?.patch ?? "",
          isBinary: fileDiffQuery.data?.isBinary ?? false,
          isTruncated: fileDiffQuery.data?.truncated ?? false,
          isLoading: fileDiffQuery.isPending && fileDiffQuery.data === null,
          error: fileDiffQuery.error,
        };

  const invalidateAfterMutation = (targetCwd: string) => {
    sourceControlEnvironment.invalidate(registry, { environmentId, cwd: targetCwd });
    void refreshVcsStatusCmd({
      environmentId,
      input: { cwd: targetCwd, omitResult: true },
    });
  };

  const reportCommandFailure = (title: string, error: unknown): string => {
    const description =
      (error instanceof Error ? errorDisplayMessage(error, messages) : null) ??
      thrownErrorMessage(error, messages) ??
      messages(msg("An error occurred."));
    setActionError(description);
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title,
        description,
      }),
    );
    return description;
  };

  const ensureWriteAllowed = (): boolean => {
    if (readEnvironmentScope(environmentId, AuthSourceControlWriteScope)) {
      return true;
    }
    const message = messages(msg("This connection cannot change source control."));
    setActionError(message);
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title: messages(msg("Source control action blocked")),
        description: message,
      }),
    );
    return false;
  };

  const handleStageFile = async (filePath: string) => {
    if (normalizedCwd === null || !ensureWriteAllowed()) return;
    setActionError(null);
    setIsMutating(true);
    const result = await stageFilesCmd({
      environmentId,
      input: { cwd: normalizedCwd, paths: [filePath] },
    });
    setIsMutating(false);
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        reportCommandFailure(
          messages(msg("Failed to stage file")),
          squashAtomCommandFailure(result),
        );
      }
      return;
    }
    setSelectedDiffTarget((current) => {
      if (
        current === null ||
        current.kind === "commit" ||
        current.kind === "staged" ||
        current.path !== filePath
      ) {
        return current;
      }
      return {
        ...current,
        kind: "staged",
        status: current.status === "untracked" ? "added" : current.status,
      };
    });
    void refreshVcsStatusCmd({
      environmentId,
      input: { cwd: normalizedCwd, omitResult: true },
    });
  };

  const handleStageAll = async () => {
    if (normalizedCwd === null || !ensureWriteAllowed()) return;
    setActionError(null);
    setIsMutating(true);
    const result = await stageFilesCmd({
      environmentId,
      input: { cwd: normalizedCwd, all: true },
    });
    setIsMutating(false);
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        reportCommandFailure(
          messages(msg("Failed to stage changes")),
          squashAtomCommandFailure(result),
        );
      }
      return;
    }
    setSelectedDiffTarget((current) => {
      if (current === null || current.kind === "commit" || current.kind === "staged") {
        return current;
      }
      return {
        ...current,
        kind: "staged",
        status: current.status === "untracked" ? "added" : current.status,
      };
    });
    void refreshVcsStatusCmd({
      environmentId,
      input: { cwd: normalizedCwd, omitResult: true },
    });
  };

  const handleUnstageFile = async (filePath: string) => {
    if (normalizedCwd === null || !ensureWriteAllowed()) return;
    setActionError(null);
    setIsMutating(true);
    const result = await unstageFilesCmd({
      environmentId,
      input: { cwd: normalizedCwd, paths: [filePath] },
    });
    setIsMutating(false);
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        reportCommandFailure(
          messages(msg("Failed to unstage file")),
          squashAtomCommandFailure(result),
        );
      }
      return;
    }
    setSelectedDiffTarget((current) => {
      if (current === null || current.kind !== "staged" || current.path !== filePath) {
        return current;
      }
      if (current.status === "added" || current.status === "untracked") {
        return { ...current, kind: "untracked", status: "untracked" };
      }
      return { ...current, kind: "unstaged" };
    });
    void refreshVcsStatusCmd({
      environmentId,
      input: { cwd: normalizedCwd, omitResult: true },
    });
  };

  const handleUnstageAll = async () => {
    if (normalizedCwd === null || !ensureWriteAllowed()) return;
    setActionError(null);
    setIsMutating(true);
    const result = await unstageFilesCmd({
      environmentId,
      input: { cwd: normalizedCwd, all: true },
    });
    setIsMutating(false);
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        reportCommandFailure(
          messages(msg("Failed to unstage changes")),
          squashAtomCommandFailure(result),
        );
      }
      return;
    }
    setSelectedDiffTarget((current) => {
      if (current === null || current.kind !== "staged") {
        return current;
      }
      if (current.status === "added" || current.status === "untracked") {
        return { ...current, kind: "untracked", status: "untracked" };
      }
      return { ...current, kind: "unstaged" };
    });
    void refreshVcsStatusCmd({
      environmentId,
      input: { cwd: normalizedCwd, omitResult: true },
    });
  };

  const handleDiscardFile = async (filePath: string, isUntracked: boolean) => {
    if (normalizedCwd === null || !ensureWriteAllowed()) return;
    setActionError(null);
    setIsMutating(true);
    const result = await discardFilesCmd({
      environmentId,
      input: { cwd: normalizedCwd, files: [{ path: filePath, untracked: isUntracked }] },
    });
    setIsMutating(false);
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        reportCommandFailure(
          messages(msg("Failed to discard changes")),
          squashAtomCommandFailure(result),
        );
      }
      return;
    }
    setSelectedDiffTarget((current) => {
      if (
        current === null ||
        current.kind === "commit" ||
        current.kind === "staged" ||
        current.path !== filePath
      ) {
        return current;
      }
      return null;
    });
    void refreshVcsStatusCmd({
      environmentId,
      input: { cwd: normalizedCwd, omitResult: true },
    });
  };

  const handleDiscardAll = async () => {
    if (normalizedCwd === null || !ensureWriteAllowed()) return;
    setActionError(null);
    setIsMutating(true);
    const result = await discardFilesCmd({
      environmentId,
      input: { cwd: normalizedCwd, all: true },
    });
    setIsMutating(false);
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        reportCommandFailure(
          messages(msg("Failed to discard changes")),
          squashAtomCommandFailure(result),
        );
      }
      return;
    }
    setSelectedDiffTarget((current) => {
      if (current === null || current.kind === "commit" || current.kind === "staged") {
        return current;
      }
      return null;
    });
    void refreshVcsStatusCmd({
      environmentId,
      input: { cwd: normalizedCwd, omitResult: true },
    });
  };

  const handleCommit = async (
    rawMessage: string,
    mode: SourceControlCommitMode,
  ): Promise<boolean> => {
    if (normalizedCwd === null || !ensureWriteAllowed()) return false;
    const trimmed = rawMessage.trim();
    const fallbackAmendSubject =
      mode === "amend"
        ? (commits.find((entry) => entry.sha === resolvedState.headSha)?.subject ??
          commits[0]?.subject ??
          "")
        : "";
    const effectiveMessage = trimmed.length > 0 ? trimmed : fallbackAmendSubject.trim();
    if (effectiveMessage.length === 0) {
      const description = messages(msg("Enter a commit message before committing."));
      setActionError(description);
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: messages(msg("Commit message required")),
          description,
        }),
      );
      return false;
    }

    setActionError(null);
    setIsCommitting(true);
    const result = await commitCmd({
      environmentId,
      input: {
        cwd: normalizedCwd,
        message: effectiveMessage,
        amend: mode === "amend",
        stageAllIfNoneStaged: resolvedState.staged.length === 0,
        push: mode === "commit-and-push",
      },
    });
    setIsCommitting(false);

    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        reportCommandFailure(messages(msg("Commit failed")), squashAtomCommandFailure(result));
      }
      return false;
    }

    const shortSha = result.value.commitSha.slice(0, 7);
    toastManager.add(
      stackedThreadToast({
        type: "success",
        title: result.value.pushed
          ? messages(msg`Committed and pushed ${{ sha: shortSha }}`)
          : mode === "amend"
            ? messages(msg`Amended commit ${{ sha: shortSha }}`)
            : messages(msg`Committed ${{ sha: shortSha }}`),
      }),
    );
    if (selectedDiffTarget !== null && selectedDiffTarget.kind !== "commit") {
      setSelectedDiffTarget(null);
    }
    void refreshVcsStatusCmd({
      environmentId,
      input: { cwd: normalizedCwd, omitResult: true },
    });
    return true;
  };

  const handleFetch = async (prune: boolean) => {
    if (normalizedCwd === null || !ensureWriteAllowed()) return;
    setActionError(null);
    setIsSyncing(true);
    const result = await fetchCmd({
      environmentId,
      input: { cwd: normalizedCwd, all: true, prune },
    });
    setIsSyncing(false);
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        reportCommandFailure(messages(msg("Fetch failed")), squashAtomCommandFailure(result));
      }
      return;
    }
    void refreshVcsStatusCmd({
      environmentId,
      input: { cwd: normalizedCwd, omitResult: true },
    });
  };

  const handlePull = async () => {
    if (normalizedCwd === null || !ensureWriteAllowed()) return;
    setActionError(null);
    setIsSyncing(true);
    const result = await pullAction.run();
    setIsSyncing(false);
    invalidateAfterMutation(normalizedCwd);
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        reportCommandFailure(messages(msg("Pull failed")), squashAtomCommandFailure(result));
      }
      return;
    }
    toastManager.add(
      stackedThreadToast({
        type: "success",
        title:
          result.value.status === "pulled"
            ? messages(msg("Pulled latest changes"))
            : messages(msg("Already up to date")),
      }),
    );
  };

  const handlePush = async (publish: boolean) => {
    if (normalizedCwd === null || !ensureWriteAllowed()) return;
    setActionError(null);
    setIsSyncing(true);
    const result = await stackedAction.run({
      actionId: randomUUID(),
      action: "push",
    });
    setIsSyncing(false);
    invalidateAfterMutation(normalizedCwd);
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        reportCommandFailure(
          publish ? messages(msg("Publish branch failed")) : messages(msg("Push failed")),
          squashAtomCommandFailure(result),
        );
      }
      return;
    }
    toastManager.add(
      stackedThreadToast({
        type: "success",
        title: publish
          ? messages(msg("Branch published"))
          : result.value.push.status === "pushed"
            ? messages(msg("Pushed changes"))
            : messages(msg("Already up to date")),
      }),
    );
  };

  const handleSync = async () => {
    if (normalizedCwd === null || !ensureWriteAllowed()) return;
    if (resolvedState.upstream === null) {
      await handlePush(true);
      return;
    }

    setActionError(null);
    setIsSyncing(true);

    if (resolvedState.behindCount > 0) {
      const pullResult = await pullAction.run();
      if (pullResult._tag === "Failure") {
        setIsSyncing(false);
        invalidateAfterMutation(normalizedCwd);
        if (!isAtomCommandInterrupted(pullResult)) {
          reportCommandFailure(
            messages(msg("Sync failed during pull")),
            squashAtomCommandFailure(pullResult),
          );
        }
        return;
      }
    }

    if (resolvedState.aheadCount > 0 || resolvedState.behindCount === 0) {
      const pushResult = await stackedAction.run({
        actionId: randomUUID(),
        action: "push",
      });
      if (pushResult._tag === "Failure") {
        setIsSyncing(false);
        invalidateAfterMutation(normalizedCwd);
        if (!isAtomCommandInterrupted(pushResult)) {
          reportCommandFailure(
            messages(msg("Sync failed during push")),
            squashAtomCommandFailure(pushResult),
          );
        }
        return;
      }
    }

    setIsSyncing(false);
    invalidateAfterMutation(normalizedCwd);
    toastManager.add(
      stackedThreadToast({
        type: "success",
        title: messages(msg("Changes synced")),
      }),
    );
  };

  const handleSwitchBranch = async (
    branchName: string,
    options?: { readonly detach?: boolean },
  ): Promise<boolean> => {
    if (normalizedCwd === null || !ensureWriteAllowed()) return false;
    setActionError(null);
    setIsMutating(true);
    const result = await switchRefCmd({
      environmentId,
      input: {
        cwd: normalizedCwd,
        refName: branchName,
        ...(options?.detach ? { detach: true } : {}),
      },
    });
    setIsMutating(false);
    invalidateAfterMutation(normalizedCwd);
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        reportCommandFailure(
          messages(msg("Failed to switch branch")),
          squashAtomCommandFailure(result),
        );
      }
      return false;
    }
    setExpandedCommitSha(null);
    if (selectedDiffTarget !== null && selectedDiffTarget.kind !== "commit") {
      setSelectedDiffTarget(null);
    }
    toastManager.add(
      stackedThreadToast({
        type: "success",
        title: options?.detach
          ? messages(msg`Checked out ${{ branch: branchName }} (detached)`)
          : messages(msg`Switched to ${{ branch: branchName }}`),
      }),
    );
    return true;
  };

  const handleCreateBranch = async (branchName: string, checkout: boolean): Promise<boolean> => {
    if (normalizedCwd === null || !ensureWriteAllowed()) return false;
    setActionError(null);
    setIsMutating(true);
    const result = await createRefCmd({
      environmentId,
      input: { cwd: normalizedCwd, refName: branchName, switchRef: checkout },
    });
    setIsMutating(false);
    invalidateAfterMutation(normalizedCwd);
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        reportCommandFailure(
          messages(msg("Failed to create branch")),
          squashAtomCommandFailure(result),
        );
      }
      return false;
    }
    toastManager.add(
      stackedThreadToast({
        type: "success",
        title: checkout
          ? messages(msg`Created and switched to ${{ branch: result.value.refName }}`)
          : messages(msg`Created branch ${{ branch: result.value.refName }}`),
      }),
    );
    return true;
  };

  const handleInitRepo = async () => {
    if (normalizedCwd === null || !ensureWriteAllowed()) return;
    setActionError(null);
    setIsMutating(true);
    const result = await initAction.run();
    setIsMutating(false);
    invalidateAfterMutation(normalizedCwd);
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        reportCommandFailure(
          messages(msg("Failed to initialize repository")),
          squashAtomCommandFailure(result),
        );
      }
      return;
    }
    toastManager.add(
      stackedThreadToast({
        type: "success",
        title: messages(msg("Initialized Git repository")),
      }),
    );
  };

  const handleRefresh = () => {
    if (normalizedCwd === null) return;
    loadMoreRequestIdRef.current += 1;
    setLoadingMoreGraphPageKey(null);
    setActionError(null);
    invalidateAfterMutation(normalizedCwd);
    stateQuery.refresh();
    commitGraphQuery.refresh();
    refsQuery.refresh();
  };

  const handleLoadMoreCommits = async () => {
    if (normalizedCwd === null || isLoadingMoreCommits || !hasMoreCommits) return;
    const requestId = ++loadMoreRequestIdRef.current;
    const requestGraphPageKey = graphPageKey;
    setLoadingMoreGraphPageKey(requestGraphPageKey);
    const result = await readCommitGraphCmd({
      environmentId,
      input: {
        cwd: normalizedCwd,
        limit: COMMIT_GRAPH_PAGE_SIZE,
        skip: commits.length,
        scope: graphScope,
        ...(graphScope === "branch" && selectedGraphBranch ? { ref: selectedGraphBranch } : {}),
      },
    });
    if (loadMoreRequestIdRef.current !== requestId) {
      return;
    }
    setLoadingMoreGraphPageKey(null);
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        reportCommandFailure(
          messages(msg("Failed to load more commits")),
          squashAtomCommandFailure(result),
        );
      }
      return;
    }
    setExtraCommitsPage((current) => {
      const existingExtra =
        current !== null && current.key === requestGraphPageKey ? current.commits : EMPTY_COMMITS;
      return {
        key: requestGraphPageKey,
        commits: [...existingExtra, ...result.value.commits],
        hasMore: result.value.hasMore,
      };
    });
  };

  const handleGraphScopeChange = (scope: SourceControlGraphScope, branchName?: string) => {
    loadMoreRequestIdRef.current += 1;
    setLoadingMoreGraphPageKey(null);
    setGraphScope(scope);
    setSelectedGraphBranch(scope === "branch" ? (branchName ?? null) : null);
    setExtraCommitsPage(null);
  };

  const handleToggleCommit = (commit: SourceControlCommitEntry) => {
    setExpandedCommitSha((current) => (current === commit.sha ? null : commit.sha));
  };

  if (normalizedCwd === null) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 bg-background p-6 text-center">
        <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <GitBranchIcon className="size-5" aria-hidden />
        </div>
        <h3 className="text-sm font-semibold text-foreground">
          <T>No workspace open</T>
        </h3>
        <p className="max-w-xs text-xs text-muted-foreground">
          {gt`Open a project workspace to inspect changes and commit history.`}
        </p>
      </div>
    );
  }

  const combinedError = actionError ?? stateQuery.error ?? commitGraphQuery.error;
  const isSyncBusy = isSyncing || pullAction.isPending || stackedAction.isPending;
  const isBusy = isMutating || isCommitting || isSyncBusy || initAction.isPending;
  const isLoading = stateQuery.isPending || commitGraphQuery.isPending;

  return (
    <SourceControlView
      state={resolvedState}
      commits={commits}
      branches={branches}
      graphScope={graphScope}
      selectedGraphBranch={selectedGraphBranch}
      selectedDiffTarget={selectedDiffTarget}
      selectedDiffContent={selectedDiffContent}
      expandedCommitSha={expandedCommitSha}
      commitFilesBySha={commitFilesBySha}
      loadingCommitFilesSha={loadingCommitFilesSha}
      hasMoreCommits={hasMoreCommits}
      isLoading={isLoading}
      isLoadingMoreCommits={isLoadingMoreCommits}
      isCommitting={isCommitting}
      isSyncing={isSyncBusy}
      isBusy={isBusy}
      errorMessage={combinedError}
      commitMessage={commitMessage}
      onCommitMessageChange={setCommitMessage}
      onCommit={handleCommit}
      onSelectDiffTarget={setSelectedDiffTarget}
      onStageFile={canWriteSourceControl ? (filePath) => void handleStageFile(filePath) : undefined}
      onUnstageFile={
        canWriteSourceControl ? (filePath) => void handleUnstageFile(filePath) : undefined
      }
      onDiscardFile={
        canWriteSourceControl
          ? (filePath, isUntracked) => void handleDiscardFile(filePath, isUntracked)
          : undefined
      }
      onStageAll={canWriteSourceControl ? () => void handleStageAll() : undefined}
      onUnstageAll={canWriteSourceControl ? () => void handleUnstageAll() : undefined}
      onDiscardAll={canWriteSourceControl ? () => void handleDiscardAll() : undefined}
      onGraphScopeChange={handleGraphScopeChange}
      onPull={canWriteSourceControl ? () => void handlePull() : undefined}
      onFetch={canWriteSourceControl ? () => void handleFetch(false) : undefined}
      onFetchPrune={canWriteSourceControl ? () => void handleFetch(true) : undefined}
      onPush={
        canWriteSourceControl ? () => void handlePush(resolvedState.upstream === null) : undefined
      }
      onSync={canWriteSourceControl ? () => void handleSync() : undefined}
      onPublishBranch={canWriteSourceControl ? () => void handlePush(true) : undefined}
      onRefresh={handleRefresh}
      onLoadMoreCommits={() => void handleLoadMoreCommits()}
      onToggleCommit={handleToggleCommit}
      onCreateBranch={canWriteSourceControl ? handleCreateBranch : undefined}
      onSwitchBranch={canWriteSourceControl ? handleSwitchBranch : undefined}
      onInitRepo={canWriteSourceControl ? () => void handleInitRepo() : undefined}
    />
  );
}
