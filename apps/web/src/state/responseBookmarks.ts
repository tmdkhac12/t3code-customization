import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import type { ThreadStructure } from "@t3tools/client-runtime/state/models";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, MessageId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ResponseBookmark } from "@t3tools/contracts/orchestrationV2";
import { useGT, useMessages } from "gt-react";

import { toastManager } from "../components/ui/toast";
import { useServerConfigs, useThreadStructureValue } from "./entities";
import { threadEnvironment } from "./threads";
import { useOrchestrationCommand } from "./use-orchestration-command";

const NO_BOOKMARKS: ReadonlyArray<ResponseBookmark> = [];

function selectResponseBookmarks(structure: ThreadStructure | null) {
  return structure?.thread.responseBookmarks ?? NO_BOOKMARKS;
}

/** The thread's bookmarked responses, newest first. */
export function useResponseBookmarks(ref: ScopedThreadRef | null) {
  return useThreadStructureValue(ref, selectResponseBookmarks);
}

/** A server that predates bookmarks drops the field without an error, so the UI stays hidden. */
export function useResponseBookmarksSupported(environmentId: EnvironmentId): boolean {
  return useServerConfigs().get(environmentId)?.responseBookmarks === true;
}

/** Saves (`preview`) or removes (`null`) a bookmark, and reports a failed save with a toast. */
export function useSetResponseBookmark() {
  const gt = useGT();
  const m = useMessages();
  const updateThreadMetadata = useOrchestrationCommand(threadEnvironment.updateMetadata, {
    reportFailure: false,
  });
  return async (threadRef: ScopedThreadRef, messageId: MessageId, preview: string | null) => {
    const result = await updateThreadMetadata({
      environmentId: threadRef.environmentId,
      input: { threadId: threadRef.threadId, responseBookmark: { messageId, preview } },
    });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: preview === null ? gt`Failed to remove bookmark` : gt`Failed to save bookmark`,
        description:
          thrownErrorMessage(squashAtomCommandFailure(result), m) ?? gt`An error occurred.`,
      });
    }
  };
}
