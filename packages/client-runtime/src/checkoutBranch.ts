import type { VcsBranchStatus, VcsRef } from "@t3tools/contracts/git";
import { graphemeCutIndex } from "@t3tools/shared/String";

export type BranchPickerGroup = "local" | "remote";

export type GroupedBranchPickerRow =
  | {
      readonly kind: "header";
      readonly id: `__group_header__:${BranchPickerGroup}`;
      readonly group: BranchPickerGroup;
      readonly showSeparator: boolean;
    }
  | {
      readonly kind: "separator";
      readonly id: "__separator__:trailing";
    }
  | {
      readonly kind: "item";
      readonly value: string;
      readonly itemIndex: number;
    };

export function groupBranchRefs<T extends Pick<VcsRef, "isRemote">>(
  refs: readonly T[],
): { readonly local: readonly T[]; readonly remote: readonly T[] } {
  const local: T[] = [];
  const remote: T[] = [];
  for (const ref of refs) {
    if (ref.isRemote) {
      remote.push(ref);
    } else {
      local.push(ref);
    }
  }
  return { local, remote };
}

export function buildGroupedBranchPickerRows(input: {
  readonly items: readonly string[];
  readonly getItemGroup: (item: string) => BranchPickerGroup | null;
}): {
  readonly selectableItems: string[];
  readonly rows: readonly GroupedBranchPickerRow[];
  readonly itemIndexToRowIndex: readonly number[];
} {
  const leadingNonBranchItems: string[] = [];
  const localItems: string[] = [];
  const remoteItems: string[] = [];
  const trailingNonBranchItems: string[] = [];
  let seenBranch = false;

  for (const item of input.items) {
    const group = input.getItemGroup(item);
    if (group === "local") {
      seenBranch = true;
      localItems.push(item);
    } else if (group === "remote") {
      seenBranch = true;
      remoteItems.push(item);
    } else if (seenBranch) {
      trailingNonBranchItems.push(item);
    } else {
      leadingNonBranchItems.push(item);
    }
  }

  const selectableItems: string[] = [];
  const rows: GroupedBranchPickerRow[] = [];
  const itemIndexToRowIndex: number[] = [];

  const pushItem = (value: string) => {
    const itemIndex = selectableItems.length;
    selectableItems.push(value);
    itemIndexToRowIndex.push(rows.length);
    rows.push({ kind: "item", value, itemIndex });
  };

  for (const item of leadingNonBranchItems) pushItem(item);

  if (localItems.length > 0) {
    rows.push({
      kind: "header",
      id: "__group_header__:local",
      group: "local",
      showSeparator: leadingNonBranchItems.length > 0,
    });
    for (const item of localItems) pushItem(item);
  }

  if (remoteItems.length > 0) {
    rows.push({
      kind: "header",
      id: "__group_header__:remote",
      group: "remote",
      showSeparator: leadingNonBranchItems.length > 0 || localItems.length > 0,
    });
    for (const item of remoteItems) pushItem(item);
  }

  if (trailingNonBranchItems.length > 0) {
    if (selectableItems.length > 0) {
      rows.push({ kind: "separator", id: "__separator__:trailing" });
    }
    for (const item of trailingNonBranchItems) pushItem(item);
  }

  return { selectableItems, rows, itemIndexToRowIndex };
}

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
