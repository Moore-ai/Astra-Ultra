package com.astra.core.api;

import com.astra.common.security.CurrentUser;
import java.util.Set;

public interface MessageCommand {
  /** intent identifies the caller and the remaining normalized request fields, without message text. */
  record Send(long conversationId, String content, Long replyToMessageId, Set<Long> mentionedUserIds,
              String idempotencyKey, String intent) {
    public Send {
      mentionedUserIds = Set.copyOf(mentionedUserIds);
    }
  }

  record Result(MessageQuery.Message message, boolean deduplicated) {}

  /** Join the caller transaction. Signal conflicting replays with BusinessException(CONFLICT). */
  Result send(CurrentUser actor, Send command);
}
