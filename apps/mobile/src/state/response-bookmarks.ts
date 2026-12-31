import { useAtomValue } from "@effect/atom-react";
import type { ThreadStructure } from "@t3tools/client-runtime/state/models";
import {
  atomCommandFailureMessage,
  isAtomCommandInterrupted,
} from "@t3tools/client-runtime/state/runtime";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId, MessageId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ResponseBookmark } from "@t3tools/contracts/orchestrationV2";
import * as Atom from "effect/reactivity/Atom";
import { useGT, useMessages } from "gt-react-native";

import * as Dialog from "../components/ui/Dialog";
import { useServerConfigs } from "./entities";
import { readEnvironmentScope } from "./session";
import { environmentThreadDetails, threadEnvironment } from "./threads";
import { useAtomCommand } from "./use-atom-command";

const NO_BOOKMARKS: ReadonlyArray<ResponseBookmark> = [];
const NO_BOOKMARKS_ATOM = Atom.make(NO_BOOKMARKS);

function selectResponseBookmarks(structure: ThreadStructure | null) {
  return structure?.thread.responseBookmarks ?? NO_BOOKMARKS;
}

/** The thread's bookmarked responses, newest first. */
export function useResponseBookmarks(ref: ScopedThreadRef | null) {
  return useAtomValue(
    ref === null
      ? NO_BOOKMARKS_ATOM
      : environmentThreadDetails.structureValueAtom(ref, selectResponseBookmarks),
  );
}

/** A server that predates bookmarks drops the field without an error, so the UI stays hidden. */
export function useResponseBookmarksSupported(environmentId: EnvironmentId): boolean {
  return useServerConfigs().get(environmentId)?.responseBookmarks === true;
}

/** Saves (`preview`) or removes (`null`) a bookmark; a failure shows an alert. */
export function useSetResponseBookmark() {
  const gt = useGT();
  const m = useMessages();
  const updateThreadMetadata = useAtomCommand(threadEnvironment.updateMetadata, {
    reportFailure: false,
  });
  return async (threadRef: ScopedThreadRef, messageId: MessageId, preview: string | null) => {
    if (!readEnvironmentScope(threadRef.environmentId, AuthOrchestrationOperateScope)) return;
    const result = await updateThreadMetadata({
      environmentId: threadRef.environmentId,
      input: { threadId: threadRef.threadId, responseBookmark: { messageId, preview } },
    });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      Dialog.alert(
        preview === null ? gt`Could not remove bookmark` : gt`Could not save bookmark`,
        atomCommandFailureMessage(result, m),
      );
    }
  };
}
