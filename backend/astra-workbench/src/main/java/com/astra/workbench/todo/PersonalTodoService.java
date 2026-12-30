package com.astra.workbench.todo;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.AuditAction;
import com.astra.core.api.AuditService;
import com.astra.core.api.AuditTarget;
import com.astra.workbench.query.WorkbenchReadModel;
import com.astra.workbench.query.WorkbenchSupport;
import com.astra.workbench.store.WorkbenchStore;
import com.astra.workbench.store.entity.WbPersonalTodo;
import com.astra.workbench.store.entity.WbTask;
import com.astra.workbench.web.dto.WorkbenchDtos;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Objects;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Personal todo service; only the task owner can change an unfinished task's private todo. */
@Service
public class PersonalTodoService {
    private final WorkbenchStore store;
    private final WorkbenchReadModel readModel;
    private final AuditService auditService;
    private final Clock clock;

    @org.springframework.beans.factory.annotation.Autowired
    public PersonalTodoService(WorkbenchStore store, WorkbenchReadModel readModel,
                               AuditService auditService) {
        this(store, readModel, auditService, Clock.system(WorkbenchSupport.SHANGHAI));
    }

    public PersonalTodoService(WorkbenchStore store, WorkbenchReadModel readModel,
                               AuditService auditService, Clock clock) {
        this.store = store;
        this.readModel = readModel;
        this.auditService = auditService;
        this.clock = clock;
    }

    @Transactional(rollbackFor = Exception.class)
    public WorkbenchDtos.PersonalTodoDto upsert(CurrentUser actor, long taskId,
                                                WorkbenchDtos.PersonalTodoRequest request,
                                                String requestId) {
        WorkbenchSupport.requireBusinessActor(actor);
        if (request == null || request.text() == null || request.text().isBlank()
            || request.text().length() > 80) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "待办事项不能为空且不超过 80 字");
        }
        WbTask task = readModel.requireVisibleTask(actor, taskId);
        requireOwnerAndUnfinished(actor, task);
        LocalDateTime now = WorkbenchSupport.now(clock);
        WbPersonalTodo existing = store.findPersonalTodo(actor.userId(), taskId).orElse(null);
        if (existing == null) {
            WbPersonalTodo todo = new WbPersonalTodo();
            todo.setUserId(actor.userId());
            todo.setTaskId(taskId);
            todo.setTodoText(request.text());
            todo.setDueDate(request.dueDate());
            todo.setCreatedAt(now);
            todo.setUpdatedAt(now);
            store.insertPersonalTodo(todo);
            audit(actor, AuditAction.PERSONAL_TODO_UPSERTED, todo.getId(), task.getCode(),
                "保存个人待办 " + task.getCode(), requestId);
            return toDto(todo);
        }
        store.updatePersonalTodo(existing.getId(), request.text(), request.dueDate(), now);
        audit(actor, AuditAction.PERSONAL_TODO_UPSERTED, existing.getId(), task.getCode(),
            "更新个人待办 " + task.getCode(), requestId);
        return new WorkbenchDtos.PersonalTodoDto(existing.getId(), existing.getUserId(),
            existing.getTaskId(), request.text(), request.dueDate(),
            WorkbenchSupport.toOffset(existing.getCreatedAt()), WorkbenchSupport.toOffset(now));
    }

    @Transactional(rollbackFor = Exception.class)
    public void delete(CurrentUser actor, long taskId, String requestId) {
        WorkbenchSupport.requireBusinessActor(actor);
        WbTask task = readModel.requireVisibleTask(actor, taskId);
        requireOwnerAndUnfinished(actor, task);
        WbPersonalTodo todo = store.findPersonalTodo(actor.userId(), taskId)
            .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "个人待办不存在"));
        store.deletePersonalTodo(todo.getId());
        audit(actor, AuditAction.PERSONAL_TODO_DELETED, todo.getId(), task.getCode(),
            "删除个人待办 " + task.getCode(), requestId);
    }

    private void requireOwnerAndUnfinished(CurrentUser actor, WbTask task) {
        if (!Objects.equals(task.getOwnerId(), actor.userId())) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "仅任务负责人本人可修改个人待办");
        }
        if ("COMPLETED".equals(task.getStatus())) {
            throw new BusinessException(ErrorCode.CONFLICT, "任务已完成，不能修改个人待办");
        }
    }

    private void audit(CurrentUser actor, AuditAction action, long todoId, String taskCode,
                       String summary, String requestId) {
        String id = requestId == null || requestId.isBlank() ? WorkbenchSupport.requestId() : requestId;
        auditService.append(actor, new AuditService.Entry(action, AuditTarget.PERSONAL_TODO,
            todoId, taskCode, summary, AuditService.Result.SUCCESS, id));
    }

    private WorkbenchDtos.PersonalTodoDto toDto(WbPersonalTodo todo) {
        return new WorkbenchDtos.PersonalTodoDto(todo.getId(), todo.getUserId(), todo.getTaskId(),
            todo.getTodoText(), todo.getDueDate(), WorkbenchSupport.toOffset(todo.getCreatedAt()),
            WorkbenchSupport.toOffset(todo.getUpdatedAt()));
    }
}
