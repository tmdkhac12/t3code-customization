export type SourceControlFileStatus =
  | "added"
  | "modified"
  | "deleted"
  | "renamed"
  | "copied"
  | "untracked"
  | "typechange"
  | "unmerged";

export interface SourceControlFileEntry {
  readonly path: string;
  readonly oldPath?: string | undefined;
  readonly status: SourceControlFileStatus;
  readonly code: string;
  readonly insertions?: number | undefined;
  readonly deletions?: number | undefined;
}

export interface SourceControlState {
  readonly isGitRepo: boolean;
  readonly branch: string | null;
  readonly upstream: string | null;
  readonly headSha: string | null;
  readonly aheadCount: number;
  readonly behindCount: number;
  readonly isDetached: boolean;
  readonly staged: ReadonlyArray<SourceControlFileEntry>;
  readonly unstaged: ReadonlyArray<SourceControlFileEntry>;
  readonly conflicts: ReadonlyArray<SourceControlFileEntry>;
}

export interface SourceControlCommitRef {
  readonly name: string;
  readonly kind: "head" | "local" | "remote" | "tag";
  readonly isCurrent?: boolean | undefined;
}

export interface SourceControlCommitEntry {
  readonly sha: string;
  readonly shortSha: string;
  readonly parents: ReadonlyArray<string>;
  readonly subject: string;
  readonly body: string;
  readonly authorName: string;
  readonly authorEmail: string;
  readonly authorDate: string;
  readonly committedDate: string;
  readonly refs: ReadonlyArray<SourceControlCommitRef>;
}

export interface SourceControlCommitFile {
  readonly path: string;
  readonly oldPath?: string | undefined;
  readonly status: "added" | "modified" | "deleted" | "renamed" | "copied" | "typechange";
  readonly insertions: number;
  readonly deletions: number;
}

export type SourceControlGraphScope = "auto" | "all" | "current" | "branch";

export type SourceControlCommitMode = "commit" | "commit-and-push" | "amend";

export interface SourceControlBranchOption {
  readonly name: string;
  readonly isCurrent?: boolean | undefined;
  readonly isRemote?: boolean | undefined;
  readonly upstream?: string | null | undefined;
  readonly worktreePath?: string | null | undefined;
}

export type SourceControlDiffTarget =
  | {
      readonly kind: "staged" | "unstaged" | "untracked" | "conflict";
      readonly path: string;
      readonly oldPath?: string | undefined;
      readonly status: SourceControlFileStatus;
    }
  | {
      readonly kind: "commit";
      readonly commitSha: string;
      readonly shortSha: string;
      readonly subject?: string | undefined;
      readonly path: string;
      readonly oldPath?: string | undefined;
      readonly status: SourceControlCommitFile["status"];
    };

export interface SourceControlDiffContent {
  readonly patch: string;
  readonly isBinary?: boolean | undefined;
  readonly isTruncated?: boolean | undefined;
  readonly isLoading?: boolean | undefined;
  readonly error?: string | null | undefined;
}

export function splitFilePath(filePath: string): {
  readonly basename: string;
  readonly directory: string;
} {
  const normalized = filePath.replace(/\\/gu, "/");
  const lastSlash = normalized.lastIndexOf("/");
  if (lastSlash === -1) {
    return { basename: normalized, directory: "" };
  }
  return {
    basename: normalized.slice(lastSlash + 1),
    directory: normalized.slice(0, lastSlash),
  };
}

export function isSameDiffTarget(
  left: SourceControlDiffTarget | null | undefined,
  right: SourceControlDiffTarget | null | undefined,
): boolean {
  if (!left || !right) return false;
  if (left.kind !== right.kind || left.path !== right.path) return false;
  if (left.kind === "commit" && right.kind === "commit") {
    return left.commitSha === right.commitSha;
  }
  return true;
}
