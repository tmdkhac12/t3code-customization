import type { CommitGraphRail, CommitGraphRow } from "./commitGraphLayout";

const COMMIT_GRAPH_ROW_HEIGHT = 28;
export const COMMIT_GRAPH_LANE_WIDTH = 14;
export const COMMIT_GRAPH_PADDING_X = 8;

function laneX(lane: number): number {
  return COMMIT_GRAPH_PADDING_X + lane * COMMIT_GRAPH_LANE_WIDTH;
}

function buildRailPath(rail: CommitGraphRail, rowHeight: number): string {
  const x1 = laneX(rail.fromLane);
  const x2 = laneX(rail.toLane);
  const cy = rowHeight / 2;

  if (rail.segment === "top") {
    if (rail.fromLane === rail.toLane) {
      return `M ${x1} 0 L ${x1} ${cy}`;
    }
    return `M ${x1} 0 C ${x1} ${cy * 0.5}, ${x2} ${cy * 0.5}, ${x2} ${cy}`;
  }

  if (rail.segment === "bottom") {
    if (rail.fromLane === rail.toLane) {
      return `M ${x1} ${cy} L ${x1} ${rowHeight}`;
    }
    return `M ${x1} ${cy} C ${x1} ${cy + (rowHeight - cy) * 0.5}, ${x2} ${cy + (rowHeight - cy) * 0.5}, ${x2} ${rowHeight}`;
  }

  if (rail.fromLane === rail.toLane) {
    return `M ${x1} 0 L ${x1} ${rowHeight}`;
  }
  return `M ${x1} 0 C ${x1} ${rowHeight * 0.5}, ${x2} ${rowHeight * 0.5}, ${x2} ${rowHeight}`;
}

export function getCommitGraphWidth(laneCount: number): number {
  return Math.max(1, laneCount) * COMMIT_GRAPH_LANE_WIDTH + COMMIT_GRAPH_PADDING_X;
}

export interface CommitGraphSvgProps {
  readonly row: CommitGraphRow;
  readonly minLanes?: number | undefined;
  readonly rowHeight?: number | undefined;
}

export function CommitGraphSvg({
  row,
  minLanes = 1,
  rowHeight = COMMIT_GRAPH_ROW_HEIGHT,
}: CommitGraphSvgProps) {
  const visibleLanes = Math.max(row.maxLanes, minLanes);
  const width = getCommitGraphWidth(visibleLanes);
  const cx = laneX(row.lane);
  const cy = rowHeight / 2;

  return (
    <svg
      aria-hidden="true"
      className="shrink-0 overflow-visible"
      width={width}
      height={rowHeight}
      viewBox={`0 0 ${width} ${rowHeight}`}
    >
      {row.rails.map((rail) => (
        <path
          key={`${rail.kind}-${rail.segment}-${rail.fromLane}-${rail.toLane}-${rail.color}`}
          d={buildRailPath(rail, rowHeight)}
          fill="none"
          stroke={rail.color}
          strokeWidth={1.75}
          strokeLinecap="butt"
        />
      ))}

      {row.isMerge || row.isHead ? (
        <g>
          <circle
            cx={cx}
            cy={cy}
            r={5.1}
            className="fill-background"
            stroke={row.color}
            strokeWidth={1.6}
          />
          <circle cx={cx} cy={cy} r={row.isHead && !row.isMerge ? 2.4 : 2.0} fill={row.color} />
        </g>
      ) : (
        <g>
          <circle cx={cx} cy={cy} r={4.75} className="fill-background" />
          <circle cx={cx} cy={cy} r={3.5} fill={row.color} />
        </g>
      )}
    </svg>
  );
}
