package com.astra.workbench.testsupport;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.MessageQuery;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * M0 visibility clipping sample shared by the test-scope workbench.api samples.
 *
 * <p>Rules follow domain-model §3.3.2: questions/tasks need at least one readable source message
 * (questions without sources are visible only to their asker/assignee); an event is visible when it
 * has visible evidence or a visible question/task source. Real read-model SQL belongs to G3.</p>
 */
public final class WorkbenchVisibility {
    private WorkbenchVisibility() {
    }

    public static void requireBusinessActor(CurrentUser actor) {
        if (actor == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "未登录");
        }
        if (actor.role() == CurrentUser.Role.ADMIN) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "管理员不能访问工作台业务");
        }
        if (actor.status() != CurrentUser.AccountStatus.ACTIVE) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "账号不可用");
        }
    }

    public static List<Long> visibleSources(SeedFixture fixture, MessageQuery messageQuery,
                                            CurrentUser actor, List<Long> sourceMessageIds) {
        if (sourceMessageIds == null || sourceMessageIds.isEmpty()) {
            return List.of();
        }
        Set<Long> ordered = new LinkedHashSet<>(sourceMessageIds);
        Map<Long, MessageQuery.Message> visible = messageQuery.findVisible(actor, ordered);
        List<Long> result = new ArrayList<>();
        for (Long id : ordered) {
            if (visible.containsKey(id)) {
                result.add(id);
            }
        }
        return List.copyOf(result);
    }

    public static boolean questionVisible(SeedFixture fixture, MessageQuery messageQuery,
                                          CurrentUser actor, SeedFixture.Question question) {
        if (!question.sourceMessageIds().isEmpty()) {
            return !visibleSources(fixture, messageQuery, actor, question.sourceMessageIds()).isEmpty();
        }
        return question.askedBy() == actor.userId()
            || (question.assigneeId() != null && question.assigneeId() == actor.userId());
    }

    public static boolean taskVisible(SeedFixture fixture, MessageQuery messageQuery,
                                      CurrentUser actor, SeedFixture.Task task) {
        return !visibleSources(fixture, messageQuery, actor, task.sourceMessageIds()).isEmpty();
    }

    public static boolean eventVisible(SeedFixture fixture, MessageQuery messageQuery,
                                       CurrentUser actor, SeedFixture.Event event) {
        List<Long> evidenceIds = event.evidence().stream()
            .map(SeedFixture.Evidence::messageId)
            .toList();
        if (!visibleSources(fixture, messageQuery, actor, evidenceIds).isEmpty()) {
            return true;
        }
        for (SeedFixture.Question question : fixture.questions().values()) {
            if (Objects.equals(question.eventId(), event.id())
                && !question.sourceMessageIds().isEmpty()
                && !visibleSources(fixture, messageQuery, actor, question.sourceMessageIds()).isEmpty()) {
                return true;
            }
        }
        for (SeedFixture.Task task : fixture.tasks().values()) {
            if (task.eventId() == event.id()
                && !task.sourceMessageIds().isEmpty()
                && !visibleSources(fixture, messageQuery, actor, task.sourceMessageIds()).isEmpty()) {
                return true;
            }
        }
        return false;
    }
}
