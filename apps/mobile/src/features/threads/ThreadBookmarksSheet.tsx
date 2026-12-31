import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import { LegendList } from "@legendapp/list/react-native";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { requestThreadMessageJump } from "@t3tools/client-runtime/thread-message-jump";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ResponseBookmark } from "@t3tools/contracts/orchestrationV2";
import { useGT } from "gt-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText as Text } from "../../components/ui/AppText";
import { IconButton } from "../../components/ui/IconButton";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { SheetHeader } from "../../components/ui/SheetHeader";
import { scopedThreadKey } from "../../lib/scopedEntities";
import { useResponseBookmarks, useSetResponseBookmark } from "../../state/response-bookmarks";
import { useEnvironmentScope } from "../../state/session";

type BookmarksTarget = { readonly environmentId: string; readonly threadId: string };

function BookmarkRow(props: {
  readonly bookmark: ResponseBookmark;
  readonly canRemove: boolean;
  readonly onOpen: (bookmark: ResponseBookmark) => void;
  readonly onRemove: (bookmark: ResponseBookmark) => Promise<void>;
}) {
  const gt = useGT();
  const [removing, setRemoving] = useState(false);
  return (
    <View className="flex-row items-center rounded-xl">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={props.bookmark.preview}
        onPress={() => props.onOpen(props.bookmark)}
        className="min-w-0 flex-1 px-4 py-3"
      >
        <Text textRole="body" numberOfLines={2}>
          {props.bookmark.preview}
        </Text>
      </Pressable>
      {props.canRemove ? (
        <IconButton
          icon="xmark"
          accessibilityLabel={gt`Remove bookmark`}
          disabled={removing}
          onPress={() => {
            setRemoving(true);
            void props.onRemove(props.bookmark).finally(() => setRemoving(false));
          }}
        />
      ) : null}
    </View>
  );
}

/** The thread's bookmarked responses; picking one closes the sheet and scrolls the thread to it. */
export function ThreadBookmarksSheet({ route }: StaticScreenProps<BookmarksTarget>) {
  const environmentId = EnvironmentId.make(route.params.environmentId);
  const threadId = ThreadId.make(route.params.threadId);
  const gt = useGT();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const threadRef = scopeThreadRef(environmentId, threadId);
  const bookmarks = useResponseBookmarks(threadRef);
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const setResponseBookmark = useSetResponseBookmark();
  const close = () => navigation.goBack();

  return (
    <View collapsable={false} className="flex-1 bg-sheet">
      <SheetHeader title={gt`Bookmarks`} onClose={close} />
      <ScreenContent>
        <View className="flex-1 bg-screen">
          {/* oxlint-disable-next-line t3code/require-registered-list-scroll -- Sheet content; sheets sit outside workspace columns and keep their own header handling. */}
          <LegendList
            data={bookmarks}
            keyExtractor={(bookmark) => bookmark.messageId}
            renderItem={({ item }) => (
              <BookmarkRow
                bookmark={item}
                canRemove={canOperate}
                onOpen={(bookmark) => {
                  close();
                  requestThreadMessageJump(
                    scopedThreadKey(environmentId, threadId),
                    bookmark.messageId,
                  );
                }}
                onRemove={(bookmark) => setResponseBookmark(threadRef, bookmark.messageId, null)}
              />
            )}
            estimatedItemSize={64}
            recycleItems
            alwaysBounceVertical
            style={{ flex: 1 }}
            contentInsetAdjustmentBehavior="automatic"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingBottom: Math.max(insets.bottom, 18) + 18,
              paddingHorizontal: 8,
            }}
            ListEmptyComponent={
              <Text className="pt-6 text-center text-sm text-foreground-muted">
                {gt`No bookmarks.`}
              </Text>
            }
          />
        </View>
      </ScreenContent>
    </View>
  );
}
