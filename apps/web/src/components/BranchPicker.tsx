import { useLegendListRef } from "~/hooks/useLegendListRef";
import {
  buildGroupedBranchPickerRows,
  isBranchInOtherWorktree,
  type BranchPickerGroup,
  type GroupedBranchPickerRow,
} from "@t3tools/client-runtime/checkout-branch";
import type { VcsRef } from "@t3tools/contracts/git";
import { LegendList, type LegendListRef } from "@legendapp/list/react";
import { CloudIcon } from "lucide-react";
import { useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { T, useGT } from "gt-react";

import { MiddleTruncate } from "./ui/middle-truncate";
import { cn } from "../lib/utils";
import { RefreshIcon } from "./ui/refresh-icon";
import { Switch } from "./ui/switch";
import { getVirtualizedScrollFadeClassName } from "./ui/scroll-area";
import {
  Combobox,
  ComboboxEmpty,
  ComboboxSearchInput,
  ComboboxItem,
  ComboboxListVirtualized,
  ComboboxPopup,
  ComboboxStatus,
} from "./ui/combobox";
import { SharedTooltipTrigger } from "./ui/shared-tooltip";

export function BranchPicker({
  items,
  filteredItems,
  value,
  query,
  onQueryChange,
  open,
  onOpenChange,
  onSelectItem,
  hasNextPage,
  isFetchingNextPage,
  onLoadNext,
  statusText,
  isLoadingRefs = false,
  notice,
  originControl,
  detachControl,
  popupProps,
  renderItem,
  getItemType,
  getItemGroup,
  children,
}: {
  items: string[];
  filteredItems: string[];
  value: string | null;
  query: string;
  onQueryChange: (value: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectItem: (value: string) => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadNext: () => void;
  statusText: string | null;
  isLoadingRefs?: boolean;
  notice?: string | null | undefined;
  originControl?: { checked: boolean; onCheckedChange: (checked: boolean) => void } | undefined;
  detachControl?: { checked: boolean; onCheckedChange: (checked: boolean) => void } | undefined;
  popupProps: Omit<ComponentProps<typeof ComboboxPopup>, "children">;
  renderItem: (value: string, index: number) => ReactNode;
  getItemType?: ((value: string) => string) | undefined;
  getItemGroup?: ((value: string) => BranchPickerGroup | null) | undefined;
  children: ReactNode;
}) {
  const gt = useGT();
  const highlightedValueRef = useRef<string | null>(null);
  const startFromOriginSwitchId = useId();
  const detachSwitchId = useId();
  const groupedItems = getItemGroup ? buildGroupedBranchPickerRows({ items, getItemGroup }) : null;
  const groupedFiltered = getItemGroup
    ? buildGroupedBranchPickerRows({ items: filteredItems, getItemGroup })
    : null;
  const orderedItems = groupedItems ? groupedItems.selectableItems : items;
  const orderedFilteredItems = groupedFiltered ? groupedFiltered.selectableItems : filteredItems;
  const rows: readonly GroupedBranchPickerRow[] = groupedFiltered
    ? groupedFiltered.rows
    : filteredItems.map((item, itemIndex) => ({ kind: "item", value: item, itemIndex }));
  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) highlightedValueRef.current = null;
    onOpenChange(nextOpen);
  };
  const [showTopBranchScrollFade, setShowTopBranchScrollFade] = useState(false);
  const [showBottomBranchScrollFade, setShowBottomBranchScrollFade] = useState(false);
  const fetchNextBranchPage = () => {
    if (!hasNextPage || isFetchingNextPage) {
      return;
    }

    onLoadNext();
  };
  const branchListRef = useRef<LegendListRef | null>(null);
  const updateBranchListScrollFades = () => {
    const metrics = branchListRef.current?.getState();
    if (!metrics) return;
    setShowTopBranchScrollFade(!metrics.isAtStart);
    setShowBottomBranchScrollFade(!metrics.isAtEnd);
  };
  const branchScrollRef = useLegendListRef(branchListRef, updateBranchListScrollFades);

  return (
    <Combobox
      items={orderedItems}
      filteredItems={orderedFilteredItems}
      autoHighlight
      virtualized
      onItemHighlighted={(value, eventDetails) => {
        highlightedValueRef.current = typeof value === "string" ? value : null;
        if (!open || eventDetails.index < 0 || eventDetails.reason !== "keyboard") {
          return;
        }
        const rowIndex = groupedFiltered
          ? (groupedFiltered.itemIndexToRowIndex[eventDetails.index] ?? eventDetails.index)
          : eventDetails.index;
        void branchListRef.current?.scrollIndexIntoView?.({
          index: rowIndex,
          animated: false,
        });
      }}
      onOpenChange={handleOpenChange}
      open={open}
      value={value}
    >
      {children}
      <ComboboxPopup {...popupProps}>
        <ComboboxSearchInput
          dir="ltr"
          pending={isLoadingRefs || isFetchingNextPage}
          placeholder={gt`Search refs...`}
          value={query}
          onChange={(event) => {
            onQueryChange(event.target.value);
            void branchListRef.current?.scrollToOffset?.({ offset: 0, animated: false });
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing || event.keyCode === 229)
              return;
            const highlightedValue = highlightedValueRef.current;
            if (highlightedValue === null || !orderedFilteredItems.includes(highlightedValue))
              return;
            (
              event as typeof event & { preventBaseUIHandler?: () => void }
            ).preventBaseUIHandler?.();
            event.preventDefault();
            event.stopPropagation();
            highlightedValueRef.current = null;
            onSelectItem(highlightedValue);
          }}
        />
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <ComboboxEmpty>
            {isLoadingRefs ? gt`Loading refs...` : <T>No refs found.</T>}
          </ComboboxEmpty>
          <div className="relative flex min-h-0 w-full max-h-56 flex-1 flex-col overflow-hidden">
            <ComboboxListVirtualized className="flex size-full min-h-0 min-w-0 flex-col">
              <LegendList<GroupedBranchPickerRow>
                ref={branchScrollRef}
                data={rows}
                initialScrollOffset={0}
                keyExtractor={(row) => (row.kind === "item" ? row.value : row.id)}
                getItemType={(row) =>
                  row.kind === "header"
                    ? row.showSeparator
                      ? "group-header-separated"
                      : "group-header"
                    : row.kind === "separator"
                      ? "group-separator"
                      : (getItemType?.(row.value) ?? "item")
                }
                renderItem={({ item: row }) => {
                  if (row.kind === "header") {
                    return (
                      <div>
                        {row.showSeparator ? (
                          <div role="separator" className="mx-2 my-1 h-px bg-border" />
                        ) : null}
                        <div
                          role="presentation"
                          className="px-2 py-1.5 font-medium text-muted-foreground text-xs"
                        >
                          {row.group === "local" ? <T>Local Branches</T> : <T>Remote Branches</T>}
                        </div>
                      </div>
                    );
                  }
                  if (row.kind === "separator") {
                    return <div role="separator" className="mx-2 my-1 h-px bg-border" />;
                  }
                  return renderItem(row.value, row.itemIndex);
                }}
                extraData={renderItem}
                estimatedItemSize={28}
                drawDistance={336}
                onScroll={updateBranchListScrollFades}
                onLayout={updateBranchListScrollFades}
                onReady={updateBranchListScrollFades}
                onEndReached={fetchNextBranchPage}
                onEndReachedThreshold={0.5}
                className={cn(
                  "min-h-0 max-h-56 scrollbar-gutter-stable overflow-x-hidden overscroll-y-contain ps-1 pe-0 py-2",
                  getVirtualizedScrollFadeClassName({
                    top: showTopBranchScrollFade,
                    bottom: showBottomBranchScrollFade,
                  }),
                )}
              />
            </ComboboxListVirtualized>
          </div>
          {originControl ? (
            <SharedTooltipTrigger
              render={
                <label
                  htmlFor={startFromOriginSwitchId}
                  className="flex cursor-pointer items-center justify-between gap-3 border-t border-border/60 px-3 py-2 text-xs"
                >
                  <span className="flex min-w-0 items-center gap-1.5 font-medium text-muted-foreground">
                    <RefreshIcon aria-hidden="true" className="size-3 shrink-0" />
                    <span className="truncate">
                      <T>Start from remote</T>
                    </span>
                  </span>
                  <Switch
                    id={startFromOriginSwitchId}
                    checked={originControl.checked}
                    size="sm"
                    aria-label={gt`Start worktree from remote`}
                    onCheckedChange={(checked) => originControl.onCheckedChange(Boolean(checked))}
                  />
                </label>
              }
              label={
                <>
                  <T>
                    Uses the latest commit of the base branch’s tracked remote branch, even if its
                    name differs. Otherwise uses the same-named branch on origin. Uses your local
                    branch if that remote branch is missing.
                  </T>
                </>
              }
              className="max-w-72 whitespace-normal"
            />
          ) : null}
          {detachControl ? (
            <SharedTooltipTrigger
              render={
                <label
                  htmlFor={detachSwitchId}
                  className="flex cursor-pointer items-center justify-between gap-3 border-t border-border/60 px-3 py-2 text-xs"
                >
                  <span className="truncate font-medium text-muted-foreground">
                    <T>Checkout detached (-d)</T>
                  </span>
                  <Switch
                    id={detachSwitchId}
                    checked={detachControl.checked}
                    size="sm"
                    aria-label={gt`Checkout detached (-d)`}
                    onCheckedChange={(checked) => detachControl.onCheckedChange(Boolean(checked))}
                  />
                </label>
              }
              label={
                <T>
                  Check out as detached HEAD (git checkout -d). Branches checked out in another
                  worktree always detach by default.
                </T>
              }
              className="max-w-72 whitespace-normal"
            />
          ) : null}
          {notice ? <ComboboxStatus>{notice}</ComboboxStatus> : null}
          {isFetchingNextPage ? (
            <ComboboxStatus>{gt`Loading more refs...`}</ComboboxStatus>
          ) : statusText ? (
            <ComboboxStatus>{statusText}</ComboboxStatus>
          ) : null}
        </div>
      </ComboboxPopup>
    </Combobox>
  );
}

export function BranchPickerRefItem({
  branch: refName,
  projectCwd: activeProjectCwd,
  currentCwd,
  detachOnSelect = false,
  index,
  value,
  disabled,
  onClick,
  onContextMenu,
}: {
  branch: VcsRef;
  projectCwd: string | null;
  currentCwd?: string | null | undefined;
  detachOnSelect?: boolean | undefined;
  index: number;
  value?: string;
  disabled?: boolean;
  onClick: ComponentProps<typeof ComboboxItem>["onClick"];
  onContextMenu?: ComponentProps<typeof ComboboxItem>["onContextMenu"];
}) {
  const gt = useGT();
  const itemValue = refName.name;
  const hasSecondaryWorktree = isBranchInOtherWorktree({
    current: refName.current,
    worktreePath: refName.worktreePath,
    currentWorktreePath: currentCwd ?? activeProjectCwd,
  });
  const baseBadge = refName.current
    ? gt({ context: "git ref badge, the checked-out branch" })`current`
    : hasSecondaryWorktree
      ? gt({ context: "git ref badge, checked out in another worktree" })`worktree`
      : refName.isRemote
        ? null
        : refName.isDefault
          ? gt({ context: "git ref badge, the default branch" })`default`
          : null;
  const badge = detachOnSelect ? (baseBadge ? `${baseBadge} · -d` : "-d") : baseBadge;
  return (
    <ComboboxItem
      disabled={disabled}
      hideIndicator
      key={itemValue}
      index={index}
      value={value ?? itemValue}
      onClick={onClick}
      onContextMenu={onContextMenu}
    >
      <div className="flex w-full min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {refName.isRemote ? (
            <CloudIcon aria-hidden="true" className="size-3.5 shrink-0 text-warning-foreground" />
          ) : null}
          <MiddleTruncate value={itemValue} className="flex-1" />
        </div>
        {badge && <span className="shrink-0 text-3xs text-muted-foreground/45">{badge}</span>}
      </div>
    </ComboboxItem>
  );
}
