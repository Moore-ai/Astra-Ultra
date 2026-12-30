package com.astra.workbench.sample;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.AuditAction;
import com.astra.core.api.AuditService;
import com.astra.core.api.AuditTarget;
import com.astra.core.api.MessageQuery;
import com.astra.core.api.UserDirectoryQuery;
import com.astra.workbench.api.TaskCommandService;
import com.astra.workbench.api.WorkbenchQueryService;
import com.astra.workbench.testsupport.SeedFixture;
import com.astra.workbench.testsupport.WorkbenchVisibility;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * M0 test-scope sample of TaskCommandService.create for Agent approval samples.
 * Event is mandatory, sources are checked one by one, owner is optional, dueText uses "" for none.
 */
public final class SampleTaskCommandService implements TaskCommandService {
    private final SeedFixture fixture;
    private final MessageQuery messageQuery;
    private final UserDirectoryQuery userDirectory;
    private final AuditService auditService;
    private final String requestId;

    public SampleTaskCommandService(SeedFixture fixture, MessageQuery messageQuery,
                                    UserDirectoryQuery userDirectory, AuditService auditService) {
        this(fixture, messageQuery, userDirectory, auditService, "req-sample");
    }

    public SampleTaskCommandService(SeedFixture fixture, MessageQuery messageQuery,
                                    UserDirectoryQuery userDirectory, AuditService auditService,
                                    String requestId) {
        this.fixture = fixture;
        this.messageQuery = messageQuery;
        this.userDirectory = userDirectory;
        this.auditService = auditService;
        this.requestId = requestId;
    }

    @Override
    public WorkbenchQueryService.Task create(CurrentUser actor, Create command) {
        WorkbenchVisibility.requireBusinessActor(actor);
        if (command == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "请求不能为空");
        }
        if (command.text() == null || command.text().isBlank()) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "任务说明不能为空");
        }
        if (command.dueText() == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "无期限时 dueText 必须传空串");
        }
        SeedFixture.Event event = fixture.event(command.eventId());
        if (event == null || !WorkbenchVisibility.eventVisible(
            fixture, messageQuery, actor, event)) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "事件不存在或不可见");
        }
        List<Long> requestedSources = distinct(command.sourceMessageIds());
        List<Long> visibleSources = WorkbenchVisibility.visibleSources(
            fixture, messageQuery, actor, requestedSources);
        if (visibleSources.size() != requestedSources.size()) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "来源消息不存在或不可见");
        }
        if (command.ownerId() != null) {
            userDirectory.requireActiveBusinessUser(actor, command.ownerId());
        }

        long id = fixture.newTaskId();
        String code = "TASK-" + id;
        String status = command.ownerId() != null ? "ASSIGNED" : "UNCONFIRMED";
        SeedFixture.Task created = new SeedFixture.Task(id, code, command.eventId(), command.text(),
            command.ownerId(), status, command.dueText(), actor.userId(), visibleSources);
        fixture.putTask(created);
        try {
            auditService.append(actor, new AuditService.Entry(AuditAction.TASK_CREATED,
                AuditTarget.TASK, id, code, "创建任务 " + code,
                AuditService.Result.SUCCESS, requestId));
        } catch (RuntimeException failure) {
            fixture.removeTask(id);
            throw failure;
        }
        return new WorkbenchQueryService.Task(created.id(), created.code(), created.text(),
            created.ownerId(), created.status(), created.dueText(), created.sourceMessageIds());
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
