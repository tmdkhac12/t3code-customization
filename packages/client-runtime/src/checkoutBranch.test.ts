import { describe, expect, it } from "vite-plus/test";

import {
  isBranchInOtherWorktree,
  resolveCheckoutBranch,
  shouldDetachBranchCheckout,
} from "./checkoutBranch.ts";

describe("resolveCheckoutBranch", () => {
  it.each([
    ["the checkout's branch", { isRepo: true, refName: "feature" }, "feature"],
    ["no branch on a detached HEAD", { isRepo: true, refName: null }, null],
    ["the fallback until status loads", undefined, "main"],
    ["the fallback for an older server without isRepo", { refName: null }, "main"],
  ] as const)("shows %s", (_label, status, expected) => {
    expect(resolveCheckoutBranch(status, "main")).toBe(expected);
  });
});

describe("shouldDetachBranchCheckout", () => {
  it.each([
    [
      "branch in another worktree defaults to detach",
      { current: false, worktreePath: "/repo/wt" },
      true,
    ],
    ["current branch does not detach by default", { current: true, worktreePath: "/repo" }, false],
    [
      "branch matching currentWorktreePath does not detach",
      { current: false, worktreePath: "/repo", currentWorktreePath: "/repo" },
      false,
    ],
    [
      "normal local branch does not detach by default",
      { current: false, worktreePath: null },
      false,
    ],
    [
      "explicit detach forces detach on normal branch",
      { current: false, worktreePath: null, detach: true },
      true,
    ],
  ] as const)("%s", (_label, input, expected) => {
    expect(shouldDetachBranchCheckout(input)).toBe(expected);
    if (!("detach" in input)) {
      expect(isBranchInOtherWorktree(input)).toBe(expected);
    }
  });
});
