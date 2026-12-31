import type { MessageId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ResponseBookmark } from "@t3tools/contracts/orchestrationV2";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { BookmarkIcon, XIcon } from "lucide-react";
import { useState } from "react";

import { openAssistantCitation, useSideChatParentId } from "../../lib/assistantCitationNavigation";
import {
  useResponseBookmarks,
  useResponseBookmarksSupported,
  useSetResponseBookmark,
} from "../../state/responseBookmarks";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../ui/popover";

function BookmarkRow({
  bookmark,
  canRemove,
  onOpen,
  onRemove,
}: {
  readonly bookmark: ResponseBookmark;
  readonly canRemove: boolean;
  readonly onOpen: (bookmark: ResponseBookmark) => void;
  readonly onRemove: (messageId: MessageId) => Promise<void>;
}) {
  const gt = useGT();
  const [removing, setRemoving] = useState(false);
  return (
    <li className="flex items-start gap-1">
      <button
        type="button"
        className="min-w-0 flex-1 cursor-pointer rounded-md px-2 py-1.5 text-start text-sm hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        onClick={() => onOpen(bookmark)}
      >
        <span className="line-clamp-2 wrap-anywhere" dir="auto">
          {bookmark.preview}
        </span>
      </button>
      {canRemove ? (
        <Button
          type="button"
          size="icon-xs"
          variant="ghost-muted"
          disabled={removing}
          aria-label={gt`Remove bookmark`}
          onClick={() => {
            setRemoving(true);
            void onRemove(bookmark.messageId).finally(() => setRemoving(false));
          }}
        >
          <XIcon />
        </Button>
      ) : null}
    </li>
  );
}

/** The header's list of a thread's bookmarked responses; absent while it has none. */
export function ResponseBookmarksButton({
  threadRef,
  canOperate,
}: {
  readonly threadRef: ScopedThreadRef;
  readonly canOperate: boolean;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const bookmarks = useResponseBookmarks(threadRef);
  const supported = useResponseBookmarksSupported(threadRef.environmentId);
  const parentThreadId = useSideChatParentId(threadRef);
  const setResponseBookmark = useSetResponseBookmark();
  const [open, setOpen] = useState(false);
  if (open && bookmarks.length === 0) setOpen(false);
  if (!supported || bookmarks.length === 0) return null;

  const openBookmark = ({ messageId, preview }: ResponseBookmark) => {
    setOpen(false);
    openAssistantCitation(
      navigate,
      {
        version: 1,
        ...threadRef,
        messageId,
        text: preview,
        start: 0,
        end: preview.length,
        prefix: "",
        suffix: "",
      },
      parentThreadId,
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<Button type="button" size="xs" variant="ghost-muted" aria-label={gt`Bookmarks`} />}
      >
        <BookmarkIcon className="size-3.5" />
        <span className="tabular-nums">{bookmarks.length}</span>
      </PopoverTrigger>
      <PopoverPopup
        aria-label={gt`Bookmarks`}
        width="lg"
        padding="compact"
        align="end"
        touchBackdrop
      >
        <div className="px-2 pb-1.5">
          <PopoverTitle>
            <T>Bookmarks</T>
          </PopoverTitle>
        </div>
        <ul className="flex max-h-80 flex-col gap-0.5 overflow-y-auto">
          {bookmarks.map((bookmark) => (
            <BookmarkRow
              key={bookmark.messageId}
              bookmark={bookmark}
              canRemove={canOperate}
              onOpen={openBookmark}
              onRemove={(messageId) => setResponseBookmark(threadRef, messageId, null)}
            />
          ))}
        </ul>
      </PopoverPopup>
    </Popover>
  );
}
