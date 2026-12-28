package com.astra.core.api;

import com.astra.common.security.CurrentUser;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

public interface MessageQuery {
  record Message(long id, String code, long conversationId, long senderId, String senderName,
                 String content, OffsetDateTime sentAt, Long replyToMessageId, Set<Long> mentionedUserIds) {}

  /** Omit inaccessible ids for aggregation. Commands must verify all requested ids are present. */
  Map<Long, Message> findVisible(CurrentUser actor, Set<Long> messageIds);

  /** Most recent matching messages in ascending id order. Empty ids means all, [from,to). */
  List<Message> visibleMessages(CurrentUser actor, long conversationId, Set<Long> messageIds,
                                OffsetDateTime from, OffsetDateTime to, int limit);
}
