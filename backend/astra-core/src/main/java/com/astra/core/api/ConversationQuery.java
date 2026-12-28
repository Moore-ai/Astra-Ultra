package com.astra.core.api;

import com.astra.common.security.CurrentUser;
import java.util.Set;

public interface ConversationQuery {
  record Conversation(long id, String code, String name) {}

  Set<Long> visibleConversationIds(CurrentUser actor);

  Conversation requireReadable(CurrentUser actor, long conversationId);

  Conversation requireWritable(CurrentUser actor, long conversationId);
}
