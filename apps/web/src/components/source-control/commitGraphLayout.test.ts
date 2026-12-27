import { describe, expect, it } from "vite-plus/test";

import { COMMIT_GRAPH_COLORS, layoutCommitGraph } from "./commitGraphLayout";
import type { SourceControlCommitEntry } from "./sourceControlTypes";

function makeCommit(
  sha: string,
  parents: ReadonlyArray<string>,
  overrides: Partial<SourceControlCommitEntry> = {},
): SourceControlCommitEntry {
  return {
    sha,
    shortSha: sha.slice(0, 7),
    parents,
    subject: `Commit ${sha}`,
    body: "",
    authorName: "Ada Lovelace",
    authorEmail: "ada@example.com",
    authorDate: "2026-04-01T10:00:00Z",
    committedDate: "2026-04-01T10:00:00Z",
    refs: [],
    ...overrides,
  };
}

describe("layoutCommitGraph", () => {
  it("returns an empty array for an empty commit list", () => {
    expect(layoutCommitGraph([])).toEqual([]);
  });

  it("lays out linear history on lane 0 in primary blue with continuous rails", () => {
    const commits = [
      makeCommit("c3", ["c2"], {
        refs: [{ name: "main", kind: "local", isCurrent: true }],
      }),
      makeCommit("c2", ["c1"]),
      makeCommit("c1", []),
    ];

    const rows = layoutCommitGraph(commits, "c3");

    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      lane: 0,
      color: COMMIT_GRAPH_COLORS[0],
      isMerge: false,
      isHead: true,
      maxLanes: 1,
      incomingLanes: [],
      outgoingLanes: [{ lane: 0, color: COMMIT_GRAPH_COLORS[0] }],
    });
    expect(rows[0]?.rails).toEqual([
      {
        fromLane: 0,
        toLane: 0,
        color: COMMIT_GRAPH_COLORS[0],
        kind: "straight",
        segment: "bottom",
      },
    ]);

    expect(rows[1]).toMatchObject({
      lane: 0,
      color: COMMIT_GRAPH_COLORS[0],
      isMerge: false,
      isHead: false,
      maxLanes: 1,
      incomingLanes: [{ lane: 0, color: COMMIT_GRAPH_COLORS[0] }],
      outgoingLanes: [{ lane: 0, color: COMMIT_GRAPH_COLORS[0] }],
    });
    expect(rows[1]?.rails).toEqual([
      {
        fromLane: 0,
        toLane: 0,
        color: COMMIT_GRAPH_COLORS[0],
        kind: "straight",
        segment: "top",
      },
      {
        fromLane: 0,
        toLane: 0,
        color: COMMIT_GRAPH_COLORS[0],
        kind: "straight",
        segment: "bottom",
      },
    ]);

    expect(rows[2]).toMatchObject({
      lane: 0,
      color: COMMIT_GRAPH_COLORS[0],
      isMerge: false,
      isHead: false,
      maxLanes: 1,
      incomingLanes: [{ lane: 0, color: COMMIT_GRAPH_COLORS[0] }],
      outgoingLanes: [],
    });
  });

  it("handles a simple branch and merge cleanly and compacts back to lane 0", () => {
    // M merges feature B into main A; both descend from Base.
    const commits = [
      makeCommit("m1", ["a1", "b1"]),
      makeCommit("b1", ["base"]),
      makeCommit("a1", ["base"]),
      makeCommit("base", []),
    ];

    const rows = layoutCommitGraph(commits, "m1");

    expect(rows).toHaveLength(4);
    expect(rows[0]?.isMerge).toBe(true);
    expect(rows[0]?.isHead).toBe(true);
    expect(rows[0]?.lane).toBe(0);
    expect(rows[0]?.maxLanes).toBe(2);
    expect(rows[0]?.rails).toContainEqual({
      fromLane: 0,
      toLane: 1,
      color: COMMIT_GRAPH_COLORS[1],
      kind: "branch-out",
      segment: "bottom",
    });

    // Feature commit sits on lane 1 while lane 0 passes straight through.
    expect(rows[1]?.lane).toBe(1);
    expect(rows[1]?.color).toBe(COMMIT_GRAPH_COLORS[1]);
    expect(rows[1]?.rails).toContainEqual({
      fromLane: 0,
      toLane: 0,
      color: COMMIT_GRAPH_COLORS[0],
      kind: "pass-through",
      segment: "full",
    });

    // Main commit sits on lane 0 while lane 1 passes through toward base.
    expect(rows[2]?.lane).toBe(0);
    expect(rows[2]?.rails).toContainEqual({
      fromLane: 1,
      toLane: 1,
      color: COMMIT_GRAPH_COLORS[1],
      kind: "pass-through",
      segment: "full",
    });

    // Base merges lane 1 back into lane 0 and compacts outgoing lanes to empty.
    expect(rows[3]?.lane).toBe(0);
    expect(rows[3]?.rails).toContainEqual({
      fromLane: 1,
      toLane: 0,
      color: COMMIT_GRAPH_COLORS[1],
      kind: "merge-in",
      segment: "top",
    });
    expect(rows[3]?.outgoingLanes).toEqual([]);
  });

  it("handles nested merges and preserves rail continuity between every adjacent row", () => {
    const commits = [
      makeCommit("m-outer", ["m-inner", "feat-a"]),
      makeCommit("feat-a", ["base"]),
      makeCommit("m-inner", ["main-1", "feat-b"]),
      makeCommit("feat-b", ["main-1"]),
      makeCommit("main-1", ["base"]),
      makeCommit("base", []),
    ];

    const rows = layoutCommitGraph(commits, "m-outer");

    expect(rows).toHaveLength(6);
    expect(rows[0]?.isMerge).toBe(true);
    expect(rows[2]?.isMerge).toBe(true);

    // Every row's outgoingLanes must exactly match the next row's incomingLanes.
    for (let index = 0; index < rows.length - 1; index++) {
      expect(rows[index]?.outgoingLanes).toEqual(rows[index + 1]?.incomingLanes);
    }

    // Outer merge spawns feat-a on lane 1; inner merge spawns feat-b on lane 2.
    expect(rows[2]?.maxLanes).toBe(3);
    // By base, all lanes have converged back onto lane 0.
    expect(rows[5]?.lane).toBe(0);
    expect(rows[5]?.outgoingLanes).toEqual([]);
  });

  it("handles multiple concurrent branch tips with distinct lane colors and compaction", () => {
    const commits = [
      makeCommit("tip-main", ["shared"], {
        refs: [{ name: "main", kind: "local", isCurrent: true }],
      }),
      makeCommit("tip-feat-1", ["shared"], {
        refs: [{ name: "feat/one", kind: "local" }],
      }),
      makeCommit("tip-feat-2", ["root"], {
        refs: [{ name: "feat/two", kind: "local" }],
      }),
      makeCommit("shared", ["root"]),
      makeCommit("root", []),
    ];

    const rows = layoutCommitGraph(commits, "tip-main");

    expect(rows).toHaveLength(5);
    expect(rows[0]?.lane).toBe(0);
    expect(rows[1]?.lane).toBe(1);
    expect(rows[2]?.lane).toBe(2);

    // Distinct colors for the three concurrent branches.
    expect(new Set([rows[0]?.color, rows[1]?.color, rows[2]?.color]).size).toBe(3);

    // At `shared`, lanes 0 and 1 converge and lane 2 compacts leftward to lane 1.
    expect(rows[3]?.lane).toBe(0);
    expect(rows[3]?.rails).toContainEqual({
      fromLane: 1,
      toLane: 0,
      color: rows[1]?.color,
      kind: "merge-in",
      segment: "top",
    });
    expect(rows[3]?.rails).toContainEqual({
      fromLane: 2,
      toLane: 1,
      color: rows[2]?.color,
      kind: "pass-through",
      segment: "full",
    });

    // Continuity invariant across the compacted transition.
    for (let index = 0; index < rows.length - 1; index++) {
      expect(rows[index]?.outgoingLanes).toEqual(rows[index + 1]?.incomingLanes);
    }
  });

  it("prevents lane explosion for filtered disconnected commits while keeping visible parent links", () => {
    const commits = [
      makeCommit("match-10", ["absent-9"]),
      makeCommit("match-7", ["absent-6"]),
      makeCommit("match-5", ["match-4"]),
      makeCommit("match-4", ["absent-3"]),
      makeCommit("match-1", ["absent-0"]),
    ];

    const rows = layoutCommitGraph(commits, null, { isFiltered: true });

    expect(rows).toHaveLength(5);
    for (const row of rows) {
      expect(row.lane).toBe(0);
      expect(row.maxLanes).toBe(1);
    }
    // Disconnected commits do not emit dangling bottom rails.
    expect(rows[0]?.outgoingLanes).toEqual([]);
    expect(rows[1]?.outgoingLanes).toEqual([]);
    // Adjacent parent link present in the filtered set still connects cleanly.
    expect(rows[2]?.outgoingLanes).toEqual([{ lane: 0, color: COMMIT_GRAPH_COLORS[0] }]);
    expect(rows[3]?.incomingLanes).toEqual([{ lane: 0, color: COMMIT_GRAPH_COLORS[0] }]);
    expect(rows[3]?.outgoingLanes).toEqual([]);
  });

  it("preserves trailing outgoing rails at the bottom of paginated history", () => {
    const commits = [
      makeCommit("page-tip", ["page-parent-a", "unloaded-branch-parent"]),
      makeCommit("page-parent-a", ["unloaded-main-parent"]),
    ];

    const rows = layoutCommitGraph(commits, "page-tip");

    expect(rows).toHaveLength(2);
    expect(rows[0]?.outgoingLanes).toHaveLength(2);
    expect(rows[1]?.incomingLanes).toEqual(rows[0]?.outgoingLanes);
    expect(rows[1]?.outgoingLanes).toHaveLength(2);
  });
});
