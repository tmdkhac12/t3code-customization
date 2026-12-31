import type { MessageId } from "@t3tools/contracts/baseSchemas";
import {
  RESPONSE_BOOKMARK_PREVIEW_MAX_LENGTH,
  type ResponseBookmark,
} from "@t3tools/contracts/orchestrationV2";
import { splitsSurrogatePair } from "@t3tools/shared/assistantCitations";

/** The one-line preview stored with a bookmark; null when the text has nothing to preview. */
export function responseBookmarkPreview(text: string): string | null {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed === "") return null;
  if (collapsed.length <= RESPONSE_BOOKMARK_PREVIEW_MAX_LENGTH) return collapsed;
  const end = splitsSurrogatePair(collapsed, RESPONSE_BOOKMARK_PREVIEW_MAX_LENGTH)
    ? RESPONSE_BOOKMARK_PREVIEW_MAX_LENGTH - 1
    : RESPONSE_BOOKMARK_PREVIEW_MAX_LENGTH;
  return collapsed.slice(0, end).trimEnd();
}

export function isResponseBookmarked(
  bookmarks: ReadonlyArray<ResponseBookmark> | undefined,
  messageId: MessageId,
): boolean {
  return bookmarks?.some((bookmark) => bookmark.messageId === messageId) ?? false;
}
