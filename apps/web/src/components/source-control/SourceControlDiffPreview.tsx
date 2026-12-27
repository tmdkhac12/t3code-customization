import { T, useGT } from "gt-react";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  FileIcon,
  MinusIcon,
  PlusIcon,
  Undo2Icon,
  XIcon,
} from "lucide-react";

import { PierreEntryIcon } from "~/components/chat/PierreEntryIcon";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { ScrollArea } from "~/components/ui/scroll-area";
import { Spinner } from "~/components/ui/spinner";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { useRenderedAppearance } from "~/hooks/useTheme";
import { cn } from "~/lib/utils";
import {
  splitFilePath,
  type SourceControlDiffContent,
  type SourceControlDiffTarget,
} from "./sourceControlTypes";

type ParsedDiffLineKind = "meta" | "hunk" | "add" | "del" | "context" | "note";

interface ParsedDiffLine {
  readonly id: number;
  readonly kind: ParsedDiffLineKind;
  readonly oldLineNumber: number | null;
  readonly newLineNumber: number | null;
  readonly marker: string;
  readonly content: string;
}

const STANDARD_HUNK_HEADER_PATTERN = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/u;
const COMBINED_HUNK_HEADER_PATTERN = /^(@{3,}) .+? \+(\d+)(?:,\d+)? \1/u;

function isDiffMetaLine(rawLine: string): boolean {
  return (
    rawLine.startsWith("diff --git ") ||
    rawLine.startsWith("diff --cc ") ||
    rawLine.startsWith("diff --combined ") ||
    rawLine.startsWith("index ") ||
    rawLine.startsWith("--- ") ||
    rawLine.startsWith("+++ ") ||
    rawLine.startsWith("mode ") ||
    rawLine.startsWith("new file mode ") ||
    rawLine.startsWith("deleted file mode ") ||
    rawLine.startsWith("old mode ") ||
    rawLine.startsWith("new mode ") ||
    rawLine.startsWith("rename from ") ||
    rawLine.startsWith("rename to ") ||
    rawLine.startsWith("similarity index ")
  );
}

function parseUnifiedDiffLines(patch: string): ReadonlyArray<ParsedDiffLine> {
  if (!patch.trim()) return [];

  const rawLines = patch.replace(/\r\n/gu, "\n").split("\n");
  // Drop a single trailing empty line produced by a trailing newline in git diff output.
  if (rawLines.length > 0 && rawLines[rawLines.length - 1] === "") {
    rawLines.pop();
  }

  const parsed: ParsedDiffLine[] = [];
  let nextId = 1;
  let oldLine = 0;
  let newLine = 0;
  let inHunk = false;
  let combinedPrefixWidth = 0;

  for (const rawLine of rawLines) {
    const combinedMatch = COMBINED_HUNK_HEADER_PATTERN.exec(rawLine);
    if (combinedMatch) {
      const atMarks = combinedMatch[1] ?? "@@@";
      combinedPrefixWidth = atMarks.length - 1;
      oldLine = 0;
      newLine = Number(combinedMatch[2]);
      inHunk = true;
      parsed.push({
        id: nextId++,
        kind: "hunk",
        oldLineNumber: null,
        newLineNumber: null,
        marker: "",
        content: rawLine,
      });
      continue;
    }

    const standardMatch = STANDARD_HUNK_HEADER_PATTERN.exec(rawLine);
    if (standardMatch) {
      combinedPrefixWidth = 0;
      oldLine = Number(standardMatch[1]);
      newLine = Number(standardMatch[2]);
      inHunk = true;
      parsed.push({
        id: nextId++,
        kind: "hunk",
        oldLineNumber: null,
        newLineNumber: null,
        marker: "",
        content: rawLine,
      });
      continue;
    }

    if (!inHunk && isDiffMetaLine(rawLine)) {
      parsed.push({
        id: nextId++,
        kind: "meta",
        oldLineNumber: null,
        newLineNumber: null,
        marker: "",
        content: rawLine,
      });
      continue;
    }

    if (rawLine.startsWith("\\ ")) {
      parsed.push({
        id: nextId++,
        kind: "note",
        oldLineNumber: null,
        newLineNumber: null,
        marker: "",
        content: rawLine,
      });
      continue;
    }

    if (inHunk && combinedPrefixWidth > 0) {
      const prefix = rawLine.slice(0, combinedPrefixWidth);
      const content = rawLine.slice(combinedPrefixWidth);
      const hasAdd = prefix.includes("+");
      const hasDel = prefix.includes("-");

      if (hasDel && !hasAdd) {
        parsed.push({
          id: nextId++,
          kind: "del",
          oldLineNumber: null,
          newLineNumber: null,
          marker: "-",
          content,
        });
      } else if (hasAdd) {
        parsed.push({
          id: nextId++,
          kind: "add",
          oldLineNumber: null,
          newLineNumber: newLine,
          marker: "+",
          content,
        });
        newLine += 1;
      } else {
        parsed.push({
          id: nextId++,
          kind: "context",
          oldLineNumber: null,
          newLineNumber: newLine,
          marker: " ",
          content,
        });
        newLine += 1;
      }
      continue;
    }

    if (inHunk && rawLine.startsWith("+")) {
      parsed.push({
        id: nextId++,
        kind: "add",
        oldLineNumber: null,
        newLineNumber: newLine,
        marker: "+",
        content: rawLine.slice(1),
      });
      newLine += 1;
      continue;
    }

    if (inHunk && rawLine.startsWith("-")) {
      parsed.push({
        id: nextId++,
        kind: "del",
        oldLineNumber: oldLine,
        newLineNumber: null,
        marker: "-",
        content: rawLine.slice(1),
      });
      oldLine += 1;
      continue;
    }

    if (inHunk) {
      parsed.push({
        id: nextId++,
        kind: "context",
        oldLineNumber: oldLine,
        newLineNumber: newLine,
        marker: " ",
        content: rawLine.startsWith(" ") ? rawLine.slice(1) : rawLine,
      });
      oldLine += 1;
      newLine += 1;
      continue;
    }

    parsed.push({
      id: nextId++,
      kind: "meta",
      oldLineNumber: null,
      newLineNumber: null,
      marker: "",
      content: rawLine,
    });
  }

  return parsed;
}

export interface SourceControlDiffPreviewProps {
  readonly target: SourceControlDiffTarget;
  readonly diff: SourceControlDiffContent;
  readonly showBackButton?: boolean | undefined;
  readonly isBusy?: boolean | undefined;
  readonly onClose: () => void;
  readonly onStageFile?: ((path: string) => void) | undefined;
  readonly onUnstageFile?: ((path: string) => void) | undefined;
  readonly onDiscardFile?: ((target: SourceControlDiffTarget) => void) | undefined;
}

export function SourceControlDiffPreview({
  target,
  diff,
  showBackButton = false,
  isBusy = false,
  onClose,
  onStageFile,
  onUnstageFile,
  onDiscardFile,
}: SourceControlDiffPreviewProps) {
  const gt = useGT();
  const theme = useRenderedAppearance();
  const { basename, directory } = splitFilePath(target.path);
  const lines = parseUnifiedDiffLines(diff.patch);

  const canStage =
    (target.kind === "unstaged" || target.kind === "untracked" || target.kind === "conflict") &&
    onStageFile !== undefined;
  const canUnstage = target.kind === "staged" && onUnstageFile !== undefined;
  const canDiscard =
    (target.kind === "unstaged" || target.kind === "untracked") && onDiscardFile !== undefined;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border/70 bg-card/50 px-2.5">
        {showBackButton ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  size="icon-xs"
                  variant="ghost-muted"
                  aria-label={gt`Back to Source Control`}
                  onClick={onClose}
                />
              }
            >
              <ArrowLeftIcon />
            </TooltipTrigger>
            <TooltipPopup side="bottom">{gt`Back to Source Control`}</TooltipPopup>
          </Tooltip>
        ) : null}

        <PierreEntryIcon
          pathValue={target.path}
          kind="file"
          theme={theme}
          className="size-4 shrink-0"
        />

        <Tooltip>
          <TooltipTrigger
            render={<div className="flex min-w-0 flex-1 items-baseline gap-1.5 overflow-hidden" />}
          >
            <span dir="ltr" className="shrink-0 truncate text-xs font-medium text-foreground">
              {basename}
            </span>
            {directory ? (
              <span dir="ltr" className="min-w-0 truncate text-2xs text-muted-foreground">
                {directory}
              </span>
            ) : null}
          </TooltipTrigger>
          <TooltipPopup side="bottom" variant="path">
            {target.oldPath ? `${target.oldPath} -> ${target.path}` : target.path}
          </TooltipPopup>
        </Tooltip>

        <div className="flex shrink-0 items-center gap-1.5">
          {target.kind === "staged" ? (
            <Badge variant="success" size="sm">
              <T>Staged</T>
            </Badge>
          ) : target.kind === "unstaged" ? (
            <Badge variant="warning" size="sm">
              <T>Working Tree</T>
            </Badge>
          ) : target.kind === "untracked" ? (
            <Badge variant="info" size="sm">
              <T>Untracked</T>
            </Badge>
          ) : target.kind === "conflict" ? (
            <Badge variant="error" size="sm">
              <T>Conflict</T>
            </Badge>
          ) : target.kind === "commit" ? (
            <Badge variant="secondary" size="sm">
              <span dir="ltr" className="font-mono">
                {target.shortSha}
              </span>
            </Badge>
          ) : null}

          {canDiscard ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    size="icon-xs"
                    variant="ghost-destructive"
                    disabled={isBusy}
                    aria-label={gt`Discard changes`}
                    onClick={() => onDiscardFile?.(target)}
                  />
                }
              >
                <Undo2Icon />
              </TooltipTrigger>
              <TooltipPopup side="bottom">{gt`Discard changes`}</TooltipPopup>
            </Tooltip>
          ) : null}

          {canStage ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => onStageFile?.(target.path)}
                  />
                }
              >
                <PlusIcon />
                <T context="verb, stage file in git">Stage</T>
              </TooltipTrigger>
              <TooltipPopup side="bottom">{gt`Stage file`}</TooltipPopup>
            </Tooltip>
          ) : null}

          {canUnstage ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => onUnstageFile?.(target.path)}
                  />
                }
              >
                <MinusIcon />
                <T context="verb, unstage file in git">Unstage</T>
              </TooltipTrigger>
              <TooltipPopup side="bottom">{gt`Unstage file`}</TooltipPopup>
            </Tooltip>
          ) : null}

          {!showBackButton ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    size="icon-xs"
                    variant="ghost-muted"
                    aria-label={gt({ context: "button, closes diff preview" })`Close`}
                    onClick={onClose}
                  />
                }
              >
                <XIcon />
              </TooltipTrigger>
              <TooltipPopup side="bottom">{gt`Close diff preview`}</TooltipPopup>
            </Tooltip>
          ) : null}
        </div>
      </div>

      {diff.isTruncated ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-warning/30 bg-warning-surface px-3 py-1.5 text-2xs text-warning-foreground">
          <AlertCircleIcon className="size-3.5 shrink-0" />
          <T>Diff output was truncated because this file is large.</T>
        </div>
      ) : null}

      {diff.isLoading ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-xs text-muted-foreground">
          <Spinner size="md" tone="muted" />
          <T>Loading diff...</T>
        </div>
      ) : diff.error ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs text-destructive-foreground">
          <AlertCircleIcon className="size-5 shrink-0" />
          <p className="max-w-md">{diff.error}</p>
        </div>
      ) : diff.isBinary ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted-foreground">
          <FileIcon className="size-6 opacity-60" />
          <T>Binary file cannot be displayed as a text diff.</T>
        </div>
      ) : lines.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted-foreground">
          <FileIcon className="size-6 opacity-60" />
          <T>No text changes to display for this file.</T>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 bg-code">
          <ScrollArea className="min-h-0 flex-1" focusRing={false}>
            <div dir="ltr" className="min-w-max py-2 font-mono text-xs leading-5">
              {lines.map((line) => (
                <div
                  key={line.id}
                  className={cn(
                    "flex items-stretch px-2",
                    line.kind === "add" && "bg-diff-addition/25 text-diff-addition-foreground",
                    line.kind === "del" && "bg-diff-deletion/25 text-diff-deletion-foreground",
                    line.kind === "hunk" && "my-0.5 bg-info/10 text-info-foreground",
                    line.kind === "meta" && "text-muted-foreground",
                    line.kind === "note" && "italic text-muted-foreground",
                    line.kind === "context" && "text-foreground",
                  )}
                >
                  <span className="min-w-11 shrink-0 pe-2 text-right text-2xs text-muted-foreground/60 tabular-nums select-none">
                    {line.oldLineNumber ?? ""}
                  </span>
                  <span className="min-w-11 shrink-0 pe-2 text-right text-2xs text-muted-foreground/60 tabular-nums select-none">
                    {line.newLineNumber ?? ""}
                  </span>
                  <span className="w-4 shrink-0 text-center select-none">{line.marker}</span>
                  <span className="min-w-0 flex-1 whitespace-pre">{line.content || " "}</span>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      )}
    </div>
  );
}
