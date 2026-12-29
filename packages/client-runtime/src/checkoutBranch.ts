import type { VcsBranchStatus } from "@t3tools/contracts/git";
import { graphemeCutIndex } from "@t3tools/shared/String";

/**
 * The branch a checkout is on, from its live VCS status: `null` on a detached HEAD.
 * Until the status says it is a repository (still loading, not a repo, or an older server
 * without `isRepo`), it falls back to the caller's guess, such as the thread's branch.
 */
export function resolveCheckoutBranch(
  status: Pick<VcsBranchStatus, "refName" | "isRepo"> | null | undefined,
  fallbackBranch: string | null,
): string | null {
  return status?.isRepo ? status.refName : fallbackBranch;
}

/** Branches checked out in another worktree default to `git checkout --detach` (-d). */
export function isBranchInOtherWorktree(input: {
  readonly current?: boolean | undefined;
  readonly worktreePath?: string | null | undefined;
  readonly currentWorktreePath?: string | null | undefined;
}): boolean {
  if (input.current === true || !input.worktreePath) return false;
  return input.currentWorktreePath ? input.worktreePath !== input.currentWorktreePath : true;
}

export function shouldDetachBranchCheckout(input: {
  readonly current?: boolean | undefined;
  readonly worktreePath?: string | null | undefined;
  readonly currentWorktreePath?: string | null | undefined;
  readonly detach?: boolean | undefined;
}): boolean {
  return input.detach === true || isBranchInOtherWorktree(input);
}

const BRANCH_LABEL_MAX_LENGTH = 18;

/** A branch name for a menu row: a long one keeps its start and end, cut between letters. */
export function compactBranchLabel(branch: string): string {
  if (branch.length <= BRANCH_LABEL_MAX_LENGTH) return branch;
  const characters = Array.from(branch);
  const headLimit = Math.ceil((BRANCH_LABEL_MAX_LENGTH - 1) / 2);
  const tailLimit = Math.floor((BRANCH_LABEL_MAX_LENGTH - 1) / 2);
  let head = 0;
  for (let units = characters[0]!.length; units <= headLimit; units += characters[head]!.length) {
    head += 1;
  }
  let tail = characters.length;
  for (let units = characters[tail - 1]!.length; units <= tailLimit;) {
    tail -= 1;
    units += characters[tail - 1]!.length;
  }
  head = graphemeCutIndex(characters, head);
  while (graphemeCutIndex(characters, tail) !== tail) tail += 1;
  return `${characters.slice(0, head).join("")}…${characters.slice(tail).join("")}`;
}
