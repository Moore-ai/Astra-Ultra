package com.astra.workbench.sample;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.AuditAction;
import com.astra.core.api.AuditService;
import com.astra.core.api.AuditTarget;
import com.astra.core.api.MessageQuery;
import com.astra.core.api.UserDirectoryQuery;
import com.astra.workbench.api.QuestionCommandService;
import com.astra.workbench.api.WorkbenchQueryService;
import com.astra.workbench.testsupport.SeedFixture;
import com.astra.workbench.testsupport.WorkbenchVisibility;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * M0 test-scope sample of QuestionCommandService.create for Agent approval samples.
 * It validates every source instead of silently dropping invalid references, records the actor as asker,
 * and emulates all-or-nothing rollback when the audit write fails. Real DB transactions belong to G3/G4.
 */
public final class SampleQuestionCommandService implements QuestionCommandService {
    private final SeedFixture fixture;
    private final MessageQuery messageQuery;
    private final UserDirectoryQuery userDirectory;
    private final AuditService auditService;
    private final String requestId;

    public SampleQuestionCommandService(SeedFixture fixture, MessageQuery messageQuery,
                                        UserDirectoryQuery userDirectory, AuditService auditService) {
        this(fixture, messageQuery, userDirectory, auditService, "req-sample");
    }

    public SampleQuestionCommandService(SeedFixture fixture, MessageQuery messageQuery,
                                        UserDirectoryQuery userDirectory, AuditService auditService,
                                        String requestId) {
        this.fixture = fixture;
        this.messageQuery = messageQuery;
        this.userDirectory = userDirectory;
        this.auditService = auditService;
        this.requestId = requestId;
    }

    @Override
    public WorkbenchQueryService.Question create(CurrentUser actor, Create command) {
        WorkbenchVisibility.requireBusinessActor(actor);
        if (command == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "请求不能为空");
        }
        if (command.title() == null || command.title().isBlank()) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "问题标题不能为空");
        }
        if (command.questionText() == null || command.questionText().isBlank()) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "问题正文不能为空");
        }
        if (command.eventId() != null) {
            SeedFixture.Event event = fixture.event(command.eventId());
            if (event == null || !WorkbenchVisibility.eventVisible(
                fixture, messageQuery, actor, event)) {
                throw new BusinessException(ErrorCode.NOT_FOUND, "事件不存在或不可见");
            }
        }
        List<Long> requestedSources = distinct(command.sourceMessageIds());
        List<Long> visibleSources = WorkbenchVisibility.visibleSources(
            fixture, messageQuery, actor, requestedSources);
        if (visibleSources.size() != requestedSources.size()) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "来源消息不存在或不可见");
        }
        if (command.assigneeId() != null) {
            userDirectory.requireActiveBusinessUser(actor, command.assigneeId());
        }

        long id = fixture.newQuestionId();
        String code = "Q-" + id;
        String status = command.assigneeId() != null ? "OPEN" : "UNCLAIMED";
        SeedFixture.Question created = new SeedFixture.Question(id, code, command.eventId(),
            command.title(), command.questionText(), actor.userId(), command.assigneeId(),
            status, visibleSources);
        fixture.putQuestion(created);
        try {
            auditService.append(actor, new AuditService.Entry(AuditAction.QUESTION_CREATED,
                AuditTarget.QUESTION, id, code, "创建问题 " + code,
                AuditService.Result.SUCCESS, requestId));
        } catch (RuntimeException failure) {
            // Test-scope rollback emulation; the real service relies on the DB transaction.
            fixture.removeQuestion(id);
            throw failure;
        }
        return new WorkbenchQueryService.Question(created.id(), created.code(), created.title(),
            created.questionText(), created.eventId(), created.assigneeId(), created.status(),
            created.sourceMessageIds());
    }

    private List<Long> distinct(List<Long> sourceMessageIds) {
        if (sourceMessageIds == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "来源消息列表不能为空");
        }
        Set<Long> distinct = new LinkedHashSet<>(sourceMessageIds);
        if (distinct.contains(null)) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "来源消息 ID 不能为空");
        }
        return new ArrayList<>(distinct);
    }
}
