import { describe, expect, it } from "vite-plus/test";

import {
  buildGroupedBranchPickerRows,
  groupBranchRefs,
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

describe("groupBranchRefs", () => {
  it("partitions local and remote refs while preserving relative order", () => {
    const refs = [
      { name: "main", isRemote: false },
      { name: "origin/main", isRemote: true },
      { name: "develop" },
      { name: "origin/develop", isRemote: true },
    ];
    expect(groupBranchRefs(refs)).toEqual({
      local: [{ name: "main", isRemote: false }, { name: "develop" }],
      remote: [
        { name: "origin/main", isRemote: true },
        { name: "origin/develop", isRemote: true },
      ],
    });
  });

  it("handles empty lists", () => {
    expect(groupBranchRefs([])).toEqual({ local: [], remote: [] });
  });
});

describe("buildGroupedBranchPickerRows", () => {
  const classify = (item: string) => {
    if (item.startsWith("__")) return null;
    return item.startsWith("origin/") ? "remote" : "local";
  };

  it("groups mixed local and remote branches with headers and index mapping", () => {
    const result = buildGroupedBranchPickerRows({
      items: ["develop", "origin/main", "main", "origin/develop"],
      getItemGroup: classify,
    });
    expect(result.selectableItems).toEqual(["develop", "main", "origin/main", "origin/develop"]);
    expect(result.rows).toEqual([
      { kind: "header", id: "__group_header__:local", group: "local", showSeparator: false },
      { kind: "item", value: "develop", itemIndex: 0 },
      { kind: "item", value: "main", itemIndex: 1 },
      { kind: "header", id: "__group_header__:remote", group: "remote", showSeparator: true },
      { kind: "item", value: "origin/main", itemIndex: 2 },
      { kind: "item", value: "origin/develop", itemIndex: 3 },
    ]);
    expect(result.itemIndexToRowIndex).toEqual([1, 2, 4, 5]);
  });

  it("handles local-only branches without a remote header or separator", () => {
    const result = buildGroupedBranchPickerRows({
      items: ["develop", "main"],
      getItemGroup: classify,
    });
    expect(result.selectableItems).toEqual(["develop", "main"]);
    expect(result.rows).toEqual([
      { kind: "header", id: "__group_header__:local", group: "local", showSeparator: false },
      { kind: "item", value: "develop", itemIndex: 0 },
      { kind: "item", value: "main", itemIndex: 1 },
    ]);
    expect(result.itemIndexToRowIndex).toEqual([1, 2]);
  });

  it("handles remote-only branches without a leading separator", () => {
    const result = buildGroupedBranchPickerRows({
      items: ["origin/main", "origin/develop"],
      getItemGroup: classify,
    });
    expect(result.selectableItems).toEqual(["origin/main", "origin/develop"]);
    expect(result.rows).toEqual([
      { kind: "header", id: "__group_header__:remote", group: "remote", showSeparator: false },
      { kind: "item", value: "origin/main", itemIndex: 0 },
      { kind: "item", value: "origin/develop", itemIndex: 1 },
    ]);
    expect(result.itemIndexToRowIndex).toEqual([1, 2]);
  });

  it("keeps leading and trailing special items around grouped branches", () => {
    const result = buildGroupedBranchPickerRows({
      items: ["__checkout_pr__:42", "origin/main", "main", "__create_ref__:feat"],
      getItemGroup: classify,
    });
    expect(result.selectableItems).toEqual([
      "__checkout_pr__:42",
      "main",
      "origin/main",
      "__create_ref__:feat",
    ]);
    expect(result.rows).toEqual([
      { kind: "item", value: "__checkout_pr__:42", itemIndex: 0 },
      { kind: "header", id: "__group_header__:local", group: "local", showSeparator: true },
      { kind: "item", value: "main", itemIndex: 1 },
      { kind: "header", id: "__group_header__:remote", group: "remote", showSeparator: true },
      { kind: "item", value: "origin/main", itemIndex: 2 },
      { kind: "separator", id: "__separator__:trailing" },
      { kind: "item", value: "__create_ref__:feat", itemIndex: 3 },
    ]);
    expect(result.itemIndexToRowIndex).toEqual([0, 2, 4, 6]);
  });

  it("handles empty lists", () => {
    expect(buildGroupedBranchPickerRows({ items: [], getItemGroup: classify })).toEqual({
      selectableItems: [],
      rows: [],
      itemIndexToRowIndex: [],
    });
  });
});
