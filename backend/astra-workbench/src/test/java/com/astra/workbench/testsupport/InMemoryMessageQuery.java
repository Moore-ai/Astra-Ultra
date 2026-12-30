package com.astra.workbench.testsupport;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.MessageQuery;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Test double for MessageQuery: clips by membership before matching, sorting and limiting. */
public final class InMemoryMessageQuery implements MessageQuery {
    private final SeedFixture fixture;

    public InMemoryMessageQuery(SeedFixture fixture) {
        this.fixture = fixture;
    }

    @Override
    public Map<Long, Message> findVisible(CurrentUser actor, Set<Long> messageIds) {
        if (messageIds == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "messageIds 不能为空");
        }
        if (actor == null || actor.role() == CurrentUser.Role.ADMIN
            || actor.status() != CurrentUser.AccountStatus.ACTIVE) {
            return Collections.emptyMap();
        }
        Map<Long, Message> result = new LinkedHashMap<>();
        for (Long id : messageIds) {
            Message message = fixture.message(id);
            if (message != null && fixture.isMember(message.conversationId(), actor.userId())) {
                result.put(id, message);
            }
        }
        return Collections.unmodifiableMap(result);
    }

    @Override
    public List<Message> visibleMessages(CurrentUser actor, long conversationId, Set<Long> messageIds,
                                         OffsetDateTime from, OffsetDateTime to, int limit) {
        if (limit < 1 || limit > 100) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "limit 必须在 1 到 100 之间");
        }
        if (messageIds == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "messageIds 不能为空");
        }
        if (actor == null || actor.role() == CurrentUser.Role.ADMIN
            || actor.status() != CurrentUser.AccountStatus.ACTIVE
            || !fixture.isMember(conversationId, actor.userId())) {
            return List.of();
        }
        List<Message> matched = new ArrayList<>();
        for (Message message : fixture.messages().values()) {
            if (message.conversationId() != conversationId) {
                continue;
            }
            if (!messageIds.isEmpty() && !messageIds.contains(message.id())) {
                continue;
            }
            if (from != null && message.sentAt().isBefore(from)) {
                continue;
            }
            if (to != null && !message.sentAt().isBefore(to)) {
                continue;
            }
            matched.add(message);
        }
        matched.sort(Comparator.comparingLong(Message::id));
        if (matched.size() > limit) {
            matched = new ArrayList<>(matched.subList(matched.size() - limit, matched.size()));
        }
        return Collections.unmodifiableList(matched);
    }
}
