import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { projectEntryPath, projectPanelPath } from "@t3tools/client-runtime/project-entry-path";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ContextMenuSource } from "@t3tools/contracts/ipc";
import type { ProjectEntry } from "@t3tools/contracts/project";
import { settlePromise } from "@t3tools/client-runtime/state/runtime";
import { serializeComposerFileLink } from "@t3tools/shared/composerTrigger";
import { resolveEventKeys } from "@t3tools/shared/keybindingMatching";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Cause from "effect/Cause";
import { part, plural, T, useGT, useMessages } from "gt-react";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
} from "lucide-react";
import { type MouseEvent, type Ref, useEffect, useEffectEvent, useRef, useState } from "react";

import { dismissChatOverlaysIn } from "~/components/chat/dismissChatOverlaysIn";
import { PierreEntryIcon } from "~/components/chat/PierreEntryIcon";
import { Button } from "~/components/ui/button";
import { InputGroup, InputGroupInput } from "~/components/ui/input-group";
import { RefreshIcon } from "~/components/ui/refresh-icon";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { Spinner } from "~/components/ui/spinner";
import { toastManager } from "~/components/ui/toast";
import { useComposerHandleContext } from "~/composerHandleContext";
import { useFileContextMenu, type FileContextMenuAction } from "~/fileContextMenu";
import { writeTextToClipboard } from "~/hooks/useCopyToClipboard";
import { useStableCallback } from "~/hooks/useStableCallback";
import { useTheme } from "~/hooks/useTheme";
import { useWorkspaceMutationRefresh } from "~/hooks/useWorkspaceMutationRefresh";
import { useOwnerWindow } from "~/lib/ownerWindow";
import { cn, isMacPlatform } from "~/lib/utils";
import { readLocalApi } from "~/localApi";
import type { FileTabMode } from "~/rightPanelStore";
import { useProjectPathSearch } from "~/state/queries";

import { contextMenuSourceOf } from "../../contextMenuSource";
import { type PreviewAction, subscribePreviewAction } from "../preview/previewActionBus";
import { joinHostPath } from "./filePath";
import { isMarkdownPreviewFile } from "./filePreviewMode";
import { createFileTreeDragMentionController } from "./fileTreeDragMention";
import { readExpandedDirectories, writeExpandedDirectories } from "./fileTreeExpansion";
import { loadFileAncestors } from "./loadFileAncestors";
import { useDirectoryEntries } from "./useDirectoryEntries";
import { useFileCopy } from "./useFileCopy";
import { useFileDownload } from "./useFileDownload";

interface FileBrowserPanelProps {
  environmentId: EnvironmentId;
  cwd: string;
  projectName: string;
  selectedPath: string | null;
  selectedPathRevealId: number;
  onOpenFile: (relativePath: string, tabMode?: FileTabMode) => void;
  onOpenFilePreview?: (relativePath: string) => void;
  onSelectedFilesChange?: (paths: readonly string[]) => void;
  /** Host-folder entries use absolute paths. Avoid full traversal: disable expand-all and search only
   * loaded folders. */
  hostFolder?: boolean;
  onRefreshSelectedFile?: () => void;
  workspaceMutationId: string | null;
  answersPanelFind?: boolean;
}

interface FlattenedTreeRow {
  readonly entry: ProjectEntry;
  readonly name: string;
  readonly treePath: string;
  readonly depth: number;
  readonly isExpanded: boolean;
}

function entryTreePath(entry: ProjectEntry): string {
  return entry.kind === "directory" ? `${entry.path}/` : entry.path;
}

function parentPathOf(path: string): string {
  const slashIndex = path.lastIndexOf("/");
  return slashIndex === -1 ? "" : path.slice(0, slashIndex);
}

function baseNameOf(path: string): string {
  const slashIndex = path.lastIndexOf("/");
  return slashIndex === -1 ? path : path.slice(slashIndex + 1);
}

function compareEntries(left: ProjectEntry, right: ProjectEntry): number {
  if (left.kind !== right.kind) return left.kind === "directory" ? -1 : 1;
  return baseNameOf(left.path).localeCompare(baseNameOf(right.path), undefined, {
    sensitivity: "base",
    numeric: true,
  });
}

function ancestorPathsOf(path: string): string[] {
  const segments = path.split("/");
  const ancestors: string[] = [];
  for (let index = 1; index < segments.length; index += 1) {
    ancestors.push(segments.slice(0, index).join("/"));
  }
  return ancestors;
}

function RefreshFilesButton(props: { isPending: boolean; onRefresh: () => void }) {
  const gt = useGT();
  return (
    <SharedTooltipTrigger
      render={
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={gt`Refresh workspace files`}
          onClick={props.onRefresh}
        />
      }
      label={props.isPending ? gt`Refreshing…` : gt`Refresh files`}
    >
      <RefreshIcon refreshing={props.isPending} />
    </SharedTooltipTrigger>
  );
}

function FileSearchField({
  ref,
  ...props
}: {
  ariaLabel: string;
  name: string;
  onClose: () => void;
  onValueChange: (value: string) => void;
  ref: Ref<HTMLInputElement>;
  value: string;
}) {
  const gt = useGT();
  return (
    <InputGroup variant="ghost" className="h-7 min-w-0 flex-1">
      {/* Native search inputs clear on Escape even during IME composition. */}
      <InputGroupInput
        dir="ltr"
        ref={ref}
        type="text"
        role="searchbox"
        name={props.name}
        size="sm"
        value={props.value}
        aria-label={props.ariaLabel}
        placeholder={gt`Search files`}
        data-workspace-focus-default
        spellCheck={false}
        onChange={(event) => props.onValueChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.nativeEvent.isComposing || event.keyCode === 229)
            return;
          if (props.value || event.repeat) {
            event.preventDefault();
            event.stopPropagation();
            if (props.value) props.onClose();
            return;
          }
          props.onClose();
          event.currentTarget.blur();
        }}
      />
    </InputGroup>
  );
}

function buildExplorerTree(
  directoryEntries: readonly ProjectEntry[],
  searchEntries: readonly ProjectEntry[],
  searchPending: boolean,
  query: string,
  expandedDirs: ReadonlySet<string>,
) {
  const entryMap = new Map<string, ProjectEntry>(
    directoryEntries.map((entry) => [entry.path, entry]),
  );
  const trimmedQuery = query.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();

  if (trimmedQuery && !searchPending) {
    for (const entry of searchEntries) {
      if (!entryMap.has(entry.path)) entryMap.set(entry.path, entry);
      for (const ancestor of ancestorPathsOf(entry.path)) {
        if (!entryMap.has(ancestor)) entryMap.set(ancestor, { path: ancestor, kind: "directory" });
      }
    }
  }

  const allEntries = [...entryMap.values()];
  const entryKinds = new Map<string, ProjectEntry["kind"]>(
    allEntries.map((entry) => [entry.path, entry.kind] as const),
  );
  const directories = allEntries.filter((entry) => entry.kind === "directory");
  const expandableDirectoryPaths = directories
    .filter((entry) => !entry.ignored)
    .map((entry) => entry.path);

  let visibleEntries = allEntries;
  let searchExpandedDirs: ReadonlySet<string> | null = null;

  if (normalizedQuery.length > 0) {
    const includedPaths = new Set<string>();
    const autoExpanded = new Set<string>();
    for (const entry of allEntries) {
      if (!entry.path.toLowerCase().includes(normalizedQuery)) continue;
      includedPaths.add(entry.path);
      for (const ancestor of ancestorPathsOf(entry.path)) {
        includedPaths.add(ancestor);
        autoExpanded.add(ancestor);
      }
    }
    visibleEntries = allEntries.filter((entry) => includedPaths.has(entry.path));
    searchExpandedDirs = autoExpanded;
  }

  const childrenByParent = new Map<string, ProjectEntry[]>();
  for (const entry of visibleEntries) {
    const parent = parentPathOf(entry.path);
    const siblings = childrenByParent.get(parent);
    if (siblings) siblings.push(entry);
    else childrenByParent.set(parent, [entry]);
  }
  for (const siblings of childrenByParent.values()) {
    siblings.sort(compareEntries);
  }

  const rows: FlattenedTreeRow[] = [];
  const visit = (parentPath: string, depth: number) => {
    const children = childrenByParent.get(parentPath);
    if (!children) return;
    for (const entry of children) {
      const isDirectory = entry.kind === "directory";
      const isExpanded =
        isDirectory &&
        (searchExpandedDirs ? searchExpandedDirs.has(entry.path) : expandedDirs.has(entry.path));
      rows.push({
        entry,
        name: baseNameOf(entry.path),
        treePath: entryTreePath(entry),
        depth,
        isExpanded,
      });
      if (isExpanded) {
        visit(entry.path, depth + 1);
      }
    }
  };
  visit("", 0);

  return {
    allEntries,
    entryKinds,
    directories,
    expandableDirectoryPaths,
    rows,
  };
}

export default function FileBrowserPanel({
  environmentId,
  cwd,
  projectName,
  selectedPath: requestedPath,
  selectedPathRevealId,
  onOpenFile,
  onOpenFilePreview,
  onSelectedFilesChange,
  onRefreshSelectedFile,
  workspaceMutationId,
  hostFolder = false,
  answersPanelFind = false,
}: FileBrowserPanelProps) {
  const selectedPath =
    requestedPath && !hostFolder ? projectEntryPath(requestedPath) : requestedPath;
  const panelPath = (path: string) =>
    hostFolder ? joinHostPath(cwd, path) : projectPanelPath(path);
  const panelPathStable = useStableCallback(panelPath);

  const gt = useGT();
  const messages = useMessages();
  const { resolvedTheme } = useTheme();
  const composerRef = useComposerHandleContext();
  const view = useOwnerWindow();
  const fileContextMenu = useFileContextMenu(environmentId);
  const downloadFile = useFileDownload(environmentId);
  const copyFile = useFileCopy(environmentId);
  const {
    entries: directoryEntries,
    load,
    refresh,
    revalidate,
    ready,
    error,
    isPending,
    loadingDirectories,
  } = useDirectoryEntries(environmentId, cwd);

  const expansionRoot = `${environmentId}:${cwd}`;
  const [query, setQuery] = useState("");
  const [rootExpanded, setRootExpanded] = useState(true);
  const [expandAll, setExpandAll] = useState(false);
  const [expandedDirs, setExpandedDirs] = useState<ReadonlySet<string>>(
    () => new Set(readExpandedDirectories(expansionRoot).map((path) => path.replace(/\/+$/, ""))),
  );
  const [selectedPaths, setSelectedPaths] = useState<readonly string[]>([]);

  const treeContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [loadedRestoredDirs] = useState(() => new Set<string>());
  const treeSelectionPathRef = useRef<string | null>(null);
  const handledRevealRef = useRef<{ path: string; revealId: number } | null>(null);
  const selectedFilesRef = useRef<readonly string[]>([]);

  const [dragMention] = useState(() =>
    createFileTreeDragMentionController({
      mentionPath: panelPathStable,
    }),
  );

  const pathSearch = useProjectPathSearch(
    { environmentId, cwd: hostFolder ? null : cwd, query: query.trim().slice(0, 256) },
    200,
    undefined,
    messages,
  );

  const effectiveExpandedDirs = expandAll
    ? new Set([
        ...expandedDirs,
        ...directoryEntries
          .filter((entry) => entry.kind === "directory" && !entry.ignored)
          .map((entry) => entry.path),
      ])
    : expandedDirs;

  const { allEntries, entryKinds, directories, expandableDirectoryPaths, rows } = buildExplorerTree(
    directoryEntries,
    pathSearch.entries,
    pathSearch.isPending,
    query,
    effectiveExpandedDirs,
  );
  const hasNoSearchMatches = query.trim().length > 0 && rows.length === 0;
  const allDirectoriesExpanded =
    expandableDirectoryPaths.length > 0 &&
    expandableDirectoryPaths.every((path) => effectiveExpandedDirs.has(path));
  const collapsesAll = expandAll || allDirectoriesExpanded;
  const rootHeaderLabel = projectName.split(/[\\/]/).filter(Boolean).at(-1) ?? projectName;

  const persistExpandedDirs = (next: ReadonlySet<string>) => {
    writeExpandedDirectories(
      expansionRoot,
      [...next].map((path) => `${path}/`),
    );
  };

  const updateSelection = (nextSelectedPaths: readonly string[]) => {
    setSelectedPaths(nextSelectedPaths);
    dragMention.handleSelectionChange(nextSelectedPaths);
    const nextFiles = nextSelectedPaths.filter((path) => !path.endsWith("/"));
    selectedFilesRef.current = nextFiles;
    onSelectedFilesChange?.(nextFiles.map(panelPath));
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears reported selected files when the panel unmounts
  useEffect(() => () => onSelectedFilesChange?.([]), [onSelectedFilesChange]);

  const loadExpandedDirectories = useEffectEvent(
    (
      dirs: readonly ProjectEntry[],
      expanded: ReadonlySet<string>,
      loadDir: (path: string) => Promise<void>,
      searchQuery: string,
    ) => {
      if (searchQuery.trim().length > 0) return;
      for (const dir of dirs) {
        if (expanded.has(dir.path) && !loadedRestoredDirs.has(dir.path)) {
          loadedRestoredDirs.add(dir.path);
          void loadDir(dir.path);
        }
      }
    },
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- lazy-loads directories that are expanded from persisted state or expand-all once listed
  useEffect(() => {
    loadExpandedDirectories(directories, effectiveExpandedDirs, load, query);
  }, [directories, effectiveExpandedDirs, load, query]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- loads the selected file's ancestor directories and aborts on cleanup
  useEffect(() => {
    if (!selectedPath) return;
    const controller = new AbortController();
    void loadFileAncestors(selectedPath, load, { signal: controller.signal });
    return () => {
      controller.abort();
    };
  }, [load, selectedPath]);

  const revealSelectedPath = useEffectEvent(
    (
      targetPath: string | null,
      revealId: number,
      kinds: ReadonlyMap<string, ProjectEntry["kind"]>,
    ) => {
      if (!targetPath) {
        handledRevealRef.current = null;
        return;
      }
      const selectedKind = kinds.get(targetPath);
      if (selectedKind === undefined) {
        handledRevealRef.current = null;
        return;
      }
      const revealRequest = { path: targetPath, revealId };
      const handledReveal = handledRevealRef.current;
      if (
        handledReveal?.path === revealRequest.path &&
        handledReveal.revealId === revealRequest.revealId
      ) {
        return;
      }

      if (treeSelectionPathRef.current === targetPath) {
        treeSelectionPathRef.current = null;
        handledRevealRef.current = revealRequest;
        return;
      }
      treeSelectionPathRef.current = null;
      handledRevealRef.current = revealRequest;

      const selectedItemTreePath = selectedKind === "directory" ? `${targetPath}/` : targetPath;
      setQuery("");
      setRootExpanded(true);
      setExpandedDirs((current) => {
        const next = new Set(current);
        let changed = false;
        for (const ancestor of ancestorPathsOf(targetPath)) {
          if (!next.has(ancestor)) {
            next.add(ancestor);
            changed = true;
          }
        }
        if (selectedKind === "directory" && !next.has(targetPath)) {
          next.add(targetPath);
          changed = true;
        }
        if (changed) persistExpandedDirs(next);
        return changed ? next : current;
      });
      updateSelection([selectedItemTreePath]);

      requestAnimationFrame(() => {
        const rowElement = treeContainerRef.current?.querySelector<HTMLElement>(
          `[data-item-path="${CSS.escape(selectedItemTreePath)}"]`,
        );
        rowElement?.scrollIntoView({ block: "center" });
      });
    },
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reveals an externally selected path by expanding its ancestors, selecting it, and scrolling its DOM row into view
  useEffect(() => {
    revealSelectedPath(selectedPath, selectedPathRevealId, entryKinds);
  }, [entryKinds, selectedPath, selectedPathRevealId]);

  const toggleAllDirectories = () => {
    const nextExpanded = !collapsesAll;
    setExpandAll(nextExpanded);
    if (nextExpanded) {
      setRootExpanded(true);
      const next = new Set(effectiveExpandedDirs);
      for (const path of expandableDirectoryPaths) {
        next.add(path);
        loadedRestoredDirs.add(path);
        void load(path);
      }
      setExpandedDirs(next);
      persistExpandedDirs(next);
      return;
    }
    const empty = new Set<string>();
    setExpandedDirs(empty);
    persistExpandedDirs(empty);
  };

  const toggleDirectory = (dirPath: string) => {
    const next = new Set(effectiveExpandedDirs);
    if (next.has(dirPath)) {
      next.delete(dirPath);
      setExpandAll(false);
    } else {
      next.add(dirPath);
      loadedRestoredDirs.add(dirPath);
      void load(dirPath);
    }
    setExpandedDirs(next);
    persistExpandedDirs(next);
  };

  const closeSearch = () => {
    setQuery("");
  };

  const focusSearch = () => {
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  };

  const onPanelAction = useEffectEvent((action: PreviewAction) => {
    // Hidden panel tabs stay mounted; only the visible Files tab answers.
    if (action === "find" && searchInputRef.current?.getClientRects().length) focusSearch();
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to the panel find command, which fires while focus is anywhere in the right panel
  useEffect(() => {
    if (!answersPanelFind) return;
    return subscribePreviewAction(onPanelAction, view);
  }, [answersPanelFind, view]);

  const refreshDirectories = () => {
    refresh();
    revalidate("");
    for (const dirPath of effectiveExpandedDirs) {
      revalidate(dirPath);
    }
  };

  const handleRefresh = () => {
    refreshDirectories();
    if (query.trim()) pathSearch.refresh();
    onRefreshSelectedFile?.();
  };

  useWorkspaceMutationRefresh({
    mutationId: workspaceMutationId,
    refresh: () => {
      refreshDirectories();
      if (query.trim()) pathSearch.refresh();
    },
    resourceKey: `files:${environmentId}:${cwd}`,
  });

  const showEntryContextMenu = useStableCallback(
    (
      entry: ProjectEntry,
      position: { readonly x: number; readonly y: number },
      source: ContextMenuSource,
    ) => {
      const api = readLocalApi();
      if (!api) return;
      const relativePath = entry.path;
      const itemPath = entryTreePath(entry);
      const mention = serializeComposerFileLink(panelPath(relativePath));
      const fileTarget = {
        environmentId,
        filePath: relativePath,
        workspaceRoot: cwd,
        isDirectory: entry.kind === "directory",
      };
      const fileMenuItems = fileContextMenu.buildItems(fileTarget);
      const isFile = entry.kind === "file";
      const selectedFiles = selectedFilesRef.current;
      const downloadPaths = selectedFiles.includes(itemPath) ? selectedFiles : [itemPath];
      const count = downloadPaths.length;
      const canOpenPreview =
        onOpenFilePreview !== undefined && isFile && isMarkdownPreviewFile(relativePath);

      void settlePromise(async () => {
        const clicked = await api.contextMenu.show(
          [
            ...(isFile ? [{ id: "open-in-new-tab", label: gt`Open in new tab` }] : []),
            ...(canOpenPreview ? [{ id: "open-preview", label: gt`Open preview` }] : []),
            ...fileMenuItems,
            ...(downloadFile && entry.kind !== "directory"
              ? [
                  {
                    id: "download",
                    label:
                      count > 1
                        ? gt`${plural({ count }, { one: part`Download ${{ count }} file`, other: part`Download ${{ count }} files` })}`
                        : gt({ context: "verb, saves a file" })`Download`,
                  },
                ]
              : []),
            ...(copyFile && entry.kind !== "directory"
              ? [{ id: "copy-file", label: gt`Copy file` }]
              : []),
            { id: "copy-path", label: gt`Copy path` },
            { id: "copy-mention", label: gt`Copy mention` },
            { id: "add-to-chat", label: gt`Add to chat` },
          ],
          position,
          source,
        );
        if (clicked === null) return;
        const isFileMenuAction =
          fileMenuItems.some((item) => item.id === clicked) || clicked.startsWith("editor:");
        if (isFileMenuAction) {
          await fileContextMenu.activate(clicked as FileContextMenuAction, fileTarget);
          return;
        }
        if (clicked === "open-in-new-tab") {
          onOpenFile(panelPath(relativePath), "kept");
          return;
        }
        if (clicked === "open-preview") {
          onOpenFilePreview?.(panelPath(relativePath));
          return;
        }
        if (clicked === "download") {
          downloadFile?.(cwd, downloadPaths.map(projectPanelPath));
          return;
        }
        if (clicked === "copy-file") {
          copyFile?.(cwd, projectPanelPath(relativePath));
          return;
        }
        if (clicked === "copy-path" || clicked === "copy-mention") {
          const copyingPath = clicked === "copy-path";
          try {
            await writeTextToClipboard(copyingPath ? joinHostPath(cwd, relativePath) : mention);
          } catch (copyError) {
            toastManager.add({
              type: "error",
              title: copyingPath ? gt`Failed to copy path` : gt`Failed to copy mention`,
              description: thrownErrorMessage(copyError, messages) ?? gt`An error occurred.`,
            });
          }
          return;
        }
        if (clicked === "add-to-chat") {
          const composer = composerRef?.current;
          if (!composer) {
            toastManager.add({
              type: "error",
              title: gt`Unable to add to chat`,
              description: gt`Open a chat for this project and try again.`,
            });
            return;
          }
          const inserted = composer.insertTextAtEnd(`${mention} `, { ensureLeadingBoundary: true });
          if (!inserted) {
            toastManager.add({
              type: "error",
              title: gt`Unable to add to chat`,
              description: gt`The chat isn't ready to accept input right now.`,
            });
            return;
          }
          dismissChatOverlaysIn(view);
        }
      }).then((result) => {
        if (!AsyncResult.isSuccess(result)) throw Cause.squash(result.cause);
      });
    },
  );

  const handleRowClick = (event: MouseEvent<HTMLButtonElement>, row: FlattenedTreeRow) => {
    const isModPressed = isMacPlatform(navigator.platform) ? event.metaKey : event.ctrlKey;
    if (isModPressed) {
      const next = selectedPaths.includes(row.treePath)
        ? selectedPaths.filter((path) => path !== row.treePath)
        : [...selectedPaths, row.treePath];
      updateSelection(next);
      return;
    }

    updateSelection([row.treePath]);
    if (dragMention.isDragInProgress()) return;

    if (row.entry.kind === "directory") {
      toggleDirectory(row.entry.path);
      return;
    }
    treeSelectionPathRef.current = row.entry.path;
    onOpenFile(panelPath(row.entry.path), event.detail >= 2 ? "kept" : "preview");
  };

  const selectedPathSet = new Set(selectedPaths);

  return (
    <div
      className="flex min-h-0 flex-1 flex-col bg-background"
      data-file-browser-panel={`${environmentId}:${cwd}`}
      data-panel-find-responder={answersPanelFind ? "" : undefined}
      onDragStartCapture={(event) => dragMention.handleDragStart(event.nativeEvent)}
      onDragEnd={() => {
        const deselected = new Set<string>();
        dragMention.handleDragEnd((path) => {
          deselected.add(path);
        });
        if (deselected.size > 0) {
          updateSelection(selectedPaths.filter((path) => !deselected.has(path)));
        }
      }}
      onKeyDown={(event) => {
        const isModPressed = isMacPlatform(navigator.platform) ? event.metaKey : event.ctrlKey;
        if (!isModPressed || event.altKey || event.shiftKey || !resolveEventKeys(event).has("f"))
          return;
        event.preventDefault();
        focusSearch();
      }}
    >
      <div
        className="flex h-10 min-h-10 shrink-0 items-center gap-1 border-b border-border/60 bg-background px-2 in-data-[preview-panel-mode=inline]:mb-1 in-data-[preview-panel-mode=inline]:h-9 in-data-[preview-panel-mode=inline]:min-h-9 in-data-[preview-panel-mode=inline]:border-b-transparent"
        data-surface-subheader
      >
        <RefreshFilesButton isPending={isPending} onRefresh={handleRefresh} />
        <FileSearchField
          ref={searchInputRef}
          name="project-files-search"
          ariaLabel={gt`Search ${{ projectName }} files`}
          value={query}
          onValueChange={setQuery}
          onClose={closeSearch}
        />
        {directories.length > 0 && !hostFolder ? (
          <SharedTooltipTrigger
            render={
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={collapsesAll ? gt`Collapse all folders` : gt`Expand all folders`}
                onClick={toggleAllDirectories}
              />
            }
            label={collapsesAll ? gt`Collapse all folders` : gt`Expand all folders`}
          >
            {collapsesAll ? (
              <ChevronsDownUpIcon className="size-3.5" />
            ) : (
              <ChevronsUpDownIcon className="size-3.5" />
            )}
          </SharedTooltipTrigger>
        ) : null}
      </div>

      <button
        type="button"
        aria-expanded={rootExpanded}
        onClick={() => setRootExpanded((open) => !open)}
        className="flex h-7 shrink-0 items-center gap-1 border-b border-border/40 px-1.5 text-left text-2xs font-bold tracking-wider text-foreground/90 uppercase transition-colors select-none hover:bg-accent/50"
      >
        {rootExpanded ? (
          <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground" />
        )}
        <span className="min-w-0 flex-1 truncate">{rootHeaderLabel}</span>
      </button>

      {error || pathSearch.error ? (
        <button
          type="button"
          onClick={handleRefresh}
          className="p-4 text-left text-xs leading-relaxed text-destructive"
        >
          {gt`${{ error: error ?? pathSearch.error }} Click to retry.`}
        </button>
      ) : null}
      {query.trim() && pathSearch.truncated && !pathSearch.isPending ? (
        <div className="px-3 py-1 text-xs text-muted-foreground">
          <T>More matches available. Refine your search.</T>
        </div>
      ) : null}
      {(!ready || pathSearch.isPending) && (
        <div
          role="status"
          className={
            allEntries.length > 0 && !hasNoSearchMatches
              ? "sr-only"
              : "px-3 py-1 text-xs text-muted-foreground"
          }
        >
          <T>Loading files…</T>
        </div>
      )}
      {hasNoSearchMatches ? (
        ready && !isPending && !pathSearch.isPending && !error && !pathSearch.error ? (
          <div role="status" className="px-3 py-4 text-xs text-muted-foreground">
            <T>No matching files.</T>
          </div>
        ) : null
      ) : rootExpanded ? (
        <div
          ref={treeContainerRef}
          role="tree"
          aria-label={gt`${{ projectName }} files`}
          className="group/tree min-h-0 flex-1 overflow-y-auto py-0.5 select-none"
        >
          {rows.map((row) => {
            const isDirectory = row.entry.kind === "directory";
            const isSelected = selectedPathSet.has(row.treePath);
            const isLoadingDir =
              isDirectory && row.isExpanded && loadingDirectories.has(row.entry.path);
            return (
              <button
                key={row.treePath}
                type="button"
                role="treeitem"
                draggable
                data-item-path={row.treePath}
                aria-selected={isSelected ? "true" : undefined}
                aria-expanded={isDirectory ? row.isExpanded : undefined}
                onClick={(event) => handleRowClick(event, row)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  showEntryContextMenu(
                    row.entry,
                    { x: event.clientX, y: event.clientY },
                    contextMenuSourceOf(event),
                  );
                }}
                style={{ paddingLeft: `${row.depth * 12 + 8}px` }}
                className={cn(
                  "relative flex h-6 w-full items-center gap-1.5 pr-2 text-left text-xs leading-6 transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
                  isSelected
                    ? "bg-accent text-accent-foreground"
                    : "text-foreground/90 hover:bg-accent/50",
                )}
              >
                {row.depth > 0
                  ? Array.from({ length: row.depth }, (_, guideIndex) => (
                      <span
                        key={guideIndex}
                        aria-hidden
                        style={{ left: `${guideIndex * 12 + 14}px` }}
                        className="pointer-events-none absolute inset-y-0 w-px bg-border/0 transition-colors group-hover/tree:bg-border/50"
                      />
                    ))
                  : null}
                {isDirectory ? (
                  <ChevronRightIcon
                    className={cn(
                      "size-3.5 shrink-0 text-muted-foreground/80 transition-transform duration-100",
                      row.isExpanded && "rotate-90",
                    )}
                  />
                ) : (
                  <span className="size-3.5 shrink-0" aria-hidden />
                )}
                <PierreEntryIcon
                  pathValue={row.entry.path}
                  kind={row.entry.kind}
                  expanded={row.isExpanded}
                  theme={resolvedTheme}
                  className={cn("size-4 shrink-0", row.entry.ignored && "opacity-65")}
                />
                <span className={cn("min-w-0 flex-1 truncate", row.entry.ignored && "opacity-60")}>
                  {row.name}
                </span>
                {isLoadingDir ? (
                  <Spinner size="xs" tone="muted" className="ml-auto shrink-0" />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
