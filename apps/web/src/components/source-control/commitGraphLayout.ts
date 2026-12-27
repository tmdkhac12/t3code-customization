import type { SourceControlCommitEntry } from "./sourceControlTypes";

export const COMMIT_GRAPH_COLORS = [
  "#3b82f6",
  "#f59e0b",
  "#ec4899",
  "#b45309",
  "#14b8a6",
  "#a855f7",
  "#22c55e",
  "#ef4444",
] as const;

export type CommitGraphRailKind = "straight" | "merge-in" | "branch-out" | "pass-through";

export type CommitGraphRailSegment = "top" | "bottom" | "full";

export interface CommitGraphRail {
  readonly fromLane: number;
  readonly toLane: number;
  readonly color: string;
  readonly kind: CommitGraphRailKind;
  readonly segment: CommitGraphRailSegment;
}

export interface CommitGraphLaneEndpoint {
  readonly lane: number;
  readonly color: string;
}

export interface CommitGraphRow {
  readonly commit: SourceControlCommitEntry;
  readonly lane: number;
  readonly color: string;
  readonly isMerge: boolean;
  readonly isHead: boolean;
  readonly maxLanes: number;
  readonly rails: ReadonlyArray<CommitGraphRail>;
  readonly incomingLanes: ReadonlyArray<CommitGraphLaneEndpoint>;
  readonly outgoingLanes: ReadonlyArray<CommitGraphLaneEndpoint>;
}

export interface LayoutCommitGraphOptions {
  readonly isFiltered?: boolean | undefined;
}

interface ActiveSlot {
  readonly sha: string;
  readonly color: string;
}

interface RawNextSlot extends ActiveSlot {
  readonly origin: "pass-through" | "first-parent" | "secondary-parent";
  readonly sourceLane: number;
}

function deduplicateParents(parents: ReadonlyArray<string>): ReadonlyArray<string> {
  if (parents.length <= 1) return parents;
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const parent of parents) {
    if (seen.has(parent)) continue;
    seen.add(parent);
    unique.push(parent);
  }
  return unique;
}

function deduplicateRails(rails: ReadonlyArray<CommitGraphRail>): ReadonlyArray<CommitGraphRail> {
  if (rails.length <= 1) return rails;
  const seen = new Set<string>();
  const unique: CommitGraphRail[] = [];
  for (const rail of rails) {
    const key = `${rail.kind}-${rail.segment}-${rail.fromLane}-${rail.toLane}-${rail.color}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(rail);
  }
  return unique;
}

function findLowestFreeIndex(slots: ReadonlyArray<RawNextSlot | null>): number {
  for (let index = 0; index < slots.length; index++) {
    if (slots[index] === null) return index;
  }
  return slots.length;
}

function isHeadCommit(commit: SourceControlCommitEntry, headSha?: string | null): boolean {
  if (headSha && commit.sha === headSha) return true;
  return commit.refs.some((ref) => ref.kind === "head" || ref.isCurrent === true);
}

/**
 * Pure multi-lane Git commit graph layout engine (newest to oldest).
 * When `options.isFiltered` is true, absent parents do not reserve lanes.
 */
export function layoutCommitGraph(
  commits: ReadonlyArray<SourceControlCommitEntry>,
  headSha?: string | null,
  options?: LayoutCommitGraphOptions,
): ReadonlyArray<CommitGraphRow> {
  if (commits.length === 0) return [];

  const isFiltered = options?.isFiltered === true;
  const visibleShas = isFiltered ? new Set(commits.map((commit) => commit.sha)) : null;

  let activeSlots: Array<ActiveSlot> = [];
  let nextColorIndex = 0;

  const allocateColor = (preferredLane: number): string => {
    if (preferredLane === 0 && nextColorIndex === 0) {
      nextColorIndex = 1;
      return COMMIT_GRAPH_COLORS[0];
    }
    const color =
      COMMIT_GRAPH_COLORS[nextColorIndex % COMMIT_GRAPH_COLORS.length] ?? COMMIT_GRAPH_COLORS[0];
    nextColorIndex += 1;
    return color;
  };

  const rows: CommitGraphRow[] = [];

  for (const commit of commits) {
    const incomingLanes: CommitGraphLaneEndpoint[] = activeSlots.map((slot, index) => ({
      lane: index,
      color: slot.color,
    }));

    const matchingIndices: number[] = [];
    for (let index = 0; index < activeSlots.length; index++) {
      if (activeSlots[index]?.sha === commit.sha) {
        matchingIndices.push(index);
      }
    }

    const rails: CommitGraphRail[] = [];
    let lane: number;
    let color: string;

    if (matchingIndices.length > 0) {
      const primaryIndex = matchingIndices[0]!;
      const primarySlot = activeSlots[primaryIndex]!;
      lane = primaryIndex;
      color = primarySlot.color;

      rails.push({
        fromLane: lane,
        toLane: lane,
        color,
        kind: "straight",
        segment: "top",
      });

      for (let matchPos = 1; matchPos < matchingIndices.length; matchPos++) {
        const secondaryIndex = matchingIndices[matchPos]!;
        const secondarySlot = activeSlots[secondaryIndex];
        if (!secondarySlot) continue;
        rails.push({
          fromLane: secondaryIndex,
          toLane: lane,
          color: secondarySlot.color,
          kind: "merge-in",
          segment: "top",
        });
      }
    } else {
      lane = activeSlots.length;
      color = isFiltered && lane === 0 ? COMMIT_GRAPH_COLORS[0] : allocateColor(lane);
    }

    const matchingSet = new Set(matchingIndices);
    const rawNextSlots: Array<RawNextSlot | null> = activeSlots.map((slot, index) =>
      matchingSet.has(index)
        ? null
        : {
            sha: slot.sha,
            color: slot.color,
            origin: "pass-through",
            sourceLane: index,
          },
    );

    // Ensure rawNextSlots is large enough to hold this commit's lane if it was a fresh tip.
    while (rawNextSlots.length <= lane) {
      rawNextSlots.push(null);
    }

    const deduplicatedParents = deduplicateParents(commit.parents);
    const trackedParents = visibleShas
      ? deduplicatedParents.filter((parentSha) => visibleShas.has(parentSha))
      : deduplicatedParents;
    const secondaryTargets: Array<{ readonly rawIndex: number; readonly color: string }> = [];

    if (trackedParents.length > 0) {
      const firstParent = trackedParents[0]!;
      rawNextSlots[lane] = {
        sha: firstParent,
        color,
        origin: "first-parent",
        sourceLane: lane,
      };

      for (let parentPos = 1; parentPos < trackedParents.length; parentPos++) {
        const secondaryParent = trackedParents[parentPos]!;
        const existingIndex = rawNextSlots.findIndex(
          (slot) => slot !== null && slot.sha === secondaryParent,
        );

        if (existingIndex !== -1) {
          const existingSlot = rawNextSlots[existingIndex]!;
          secondaryTargets.push({
            rawIndex: existingIndex,
            color: existingSlot.color,
          });
        } else {
          const targetIndex = findLowestFreeIndex(rawNextSlots);
          const branchColor = allocateColor(targetIndex);
          const newSlot: RawNextSlot = {
            sha: secondaryParent,
            color: branchColor,
            origin: "secondary-parent",
            sourceLane: lane,
          };
          if (targetIndex < rawNextSlots.length) {
            rawNextSlots[targetIndex] = newSlot;
          } else {
            rawNextSlots.push(newSlot);
          }
          secondaryTargets.push({
            rawIndex: targetIndex,
            color: branchColor,
          });
        }
      }
    }

    // Compact dead lanes leftward so finished branches release horizontal space cleanly.
    const compactedSlots: ActiveSlot[] = [];
    const rawToCompacted = new Map<number, number>();

    for (let rawIndex = 0; rawIndex < rawNextSlots.length; rawIndex++) {
      const slot = rawNextSlots[rawIndex];
      if (!slot) continue;
      const compactedIndex = compactedSlots.length;
      rawToCompacted.set(rawIndex, compactedIndex);
      compactedSlots.push({ sha: slot.sha, color: slot.color });
    }

    // Emit pass-through and first-parent rails with their final compacted targets.
    for (let rawIndex = 0; rawIndex < rawNextSlots.length; rawIndex++) {
      const slot = rawNextSlots[rawIndex];
      if (!slot) continue;
      const toLane = rawToCompacted.get(rawIndex)!;

      if (slot.origin === "pass-through") {
        rails.push({
          fromLane: slot.sourceLane,
          toLane,
          color: slot.color,
          kind: "pass-through",
          segment: "full",
        });
      } else if (slot.origin === "first-parent") {
        rails.push({
          fromLane: lane,
          toLane,
          color: slot.color,
          kind: toLane === lane ? "straight" : "branch-out",
          segment: "bottom",
        });
      }
    }

    // Emit secondary parent branch-out rails.
    for (const target of secondaryTargets) {
      const toLane = rawToCompacted.get(target.rawIndex);
      if (toLane === undefined) continue;
      rails.push({
        fromLane: lane,
        toLane,
        color: target.color,
        kind: "branch-out",
        segment: "bottom",
      });
    }

    const uniqueRails = deduplicateRails(rails);

    const outgoingLanes: CommitGraphLaneEndpoint[] = compactedSlots.map((slot, index) => ({
      lane: index,
      color: slot.color,
    }));

    let highestLane = lane;
    for (const rail of uniqueRails) {
      if (rail.fromLane > highestLane) highestLane = rail.fromLane;
      if (rail.toLane > highestLane) highestLane = rail.toLane;
    }

    rows.push({
      commit,
      lane,
      color,
      isMerge: commit.parents.length > 1,
      isHead: isHeadCommit(commit, headSha),
      maxLanes: highestLane + 1,
      rails: uniqueRails,
      incomingLanes,
      outgoingLanes,
    });

    activeSlots = compactedSlots;
  }

  return rows;
}
