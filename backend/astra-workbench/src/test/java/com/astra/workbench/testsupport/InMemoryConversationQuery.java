package com.astra.workbench.testsupport;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.ConversationQuery;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;

/** Test double for ConversationQuery backed by fixture memberships. */
public final class InMemoryConversationQuery implements ConversationQuery {
    private final SeedFixture fixture;

    public InMemoryConversationQuery(SeedFixture fixture) {
        this.fixture = fixture;
    }

    @Override
    public Set<Long> visibleConversationIds(CurrentUser actor) {
        requireBusinessActor(actor);
        Set<Long> ids = new LinkedHashSet<>();
        for (Long id : fixture.conversations().keySet()) {
            if (fixture.isMember(id, actor.userId())) {
                ids.add(id);
            }
        }
        return Collections.unmodifiableSet(ids);
    }

    @Override
    public Conversation requireReadable(CurrentUser actor, long conversationId) {
        requireBusinessActor(actor);
        if (!fixture.isMember(conversationId, actor.userId())) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "会话不存在或不可见");
        }
        return fixture.conversation(conversationId);
    }

    @Override
    public Conversation requireWritable(CurrentUser actor, long conversationId) {
        return requireReadable(actor, conversationId);
    }

    private void requireBusinessActor(CurrentUser actor) {
        if (actor == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "未登录");
        }
        if (actor.role() == CurrentUser.Role.ADMIN) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "管理员不能访问业务会话");
        }
        if (actor.status() != CurrentUser.AccountStatus.ACTIVE) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "账号不可用");
        }
    }
}
