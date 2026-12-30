package com.astra.workbench.todo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.AuditAction;
import com.astra.core.api.AuditService;
import com.astra.core.api.AuditTarget;
import com.astra.workbench.query.WorkbenchReadModel;
import com.astra.workbench.query.WorkbenchSupport;
import com.astra.workbench.store.entity.WbTask;
import com.astra.workbench.testsupport.InMemoryConversationQuery;
import com.astra.workbench.testsupport.InMemoryMessageQuery;
import com.astra.workbench.testsupport.InMemoryUserDirectoryQuery;
import com.astra.workbench.testsupport.InMemoryWorkbenchStore;
import com.astra.workbench.testsupport.RecordingAuditService;
import com.astra.workbench.testsupport.SeedFixture;
import com.astra.workbench.web.dto.WorkbenchDtos;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.List;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;

/** Tests for personal todo ownership, unfinished-task rule, length limit and audit. */
class PersonalTodoServiceTest {
    private final SeedFixture seed = SeedFixture.seedSample();
    private final InMemoryWorkbenchStore store = InMemoryWorkbenchStore.fromSeed(seed);
    private final RecordingAuditService audit = new RecordingAuditService();
    private final WorkbenchReadModel readModel = new WorkbenchReadModel(store,
        new InMemoryMessageQuery(seed), new InMemoryConversationQuery(seed),
        new InMemoryUserDirectoryQuery(seed));
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-29T02:00:00Z"),
        WorkbenchSupport.SHANGHAI);
    private final PersonalTodoService service = new PersonalTodoService(store, readModel, audit, clock);
    private final CurrentUser u008 = seed.user(8);
    private final CurrentUser u002 = seed.user(2);
    private final CurrentUser admin = seed.user(21);
    private final CurrentUser disabled = seed.user(19);

    @Test
    void ownerCanUpsertUpdateAndDeleteTodoWithoutChangingTask() {
        addTask(3L, "TASK-003", 2L, "核对复测进度", 8L, "ASSIGNED", List.of(803L));
        WorkbenchDtos.PersonalTodoDto created = service.upsert(u008, 3L,
            new WorkbenchDtos.PersonalTodoRequest("核对复测进度", LocalDate.parse("2026-12-31")),
            "req_test");
        assertThat(created.id()).isEqualTo(1L);
        assertThat(created.userId()).isEqualTo(8L);
        assertThat(created.taskId()).isEqualTo(3L);
        assertThat(created.text()).isEqualTo("核对复测进度");
        assertThat(created.dueDate()).isEqualTo(LocalDate.parse("2026-12-31"));
        assertThat(created.createdAt()).isEqualTo(OffsetDateTime.parse("2026-12-29T10:00:00+08:00"));
        assertThat(created.updatedAt()).isEqualTo(created.createdAt());
        assertThat(store.findTask(3L).orElseThrow().getStatus()).isEqualTo("ASSIGNED");
        assertThat(store.listPersonalTodosByUser(8L)).hasSize(1);
        assertThat(audit.entries()).hasSize(1);
        AuditService.Entry entry = audit.entries().get(0).entry();
        assertThat(entry.actionType()).isEqualTo(AuditAction.PERSONAL_TODO_UPSERTED);
        assertThat(entry.targetType()).isEqualTo(AuditTarget.PERSONAL_TODO);
        assertThat(entry.targetId()).isEqualTo(1L);
        assertThat(entry.targetCode()).isEqualTo("TASK-003");
        assertThat(entry.summary()).isEqualTo("保存个人待办 TASK-003");
        assertThat(entry.requestId()).isEqualTo("req_test");

        WorkbenchDtos.PersonalTodoDto updated = service.upsert(u008, 3L,
            new WorkbenchDtos.PersonalTodoRequest("已更新待办", null), "req_test");
        assertThat(updated.id()).isEqualTo(1L);
        assertThat(updated.text()).isEqualTo("已更新待办");
        assertThat(updated.dueDate()).isNull();
        assertThat(updated.createdAt()).isEqualTo(created.createdAt());
        assertThat(store.listPersonalTodosByUser(8L)).hasSize(1);
        assertThat(audit.entries()).hasSize(2);
        assertThat(audit.entries().get(1).entry().summary()).isEqualTo("更新个人待办 TASK-003");

        service.delete(u008, 3L, "req_test");
        assertThat(store.listPersonalTodosByUser(8L)).isEmpty();
        assertThat(audit.entries()).hasSize(3);
        AuditService.Entry deleted = audit.entries().get(2).entry();
        assertThat(deleted.actionType()).isEqualTo(AuditAction.PERSONAL_TODO_DELETED);
        assertThat(deleted.targetId()).isEqualTo(1L);
        assertThat(deleted.targetCode()).isEqualTo("TASK-003");
        assertBusinessError(() -> service.delete(u008, 3L, "req_test"), ErrorCode.NOT_FOUND);
    }

    @Test
    void nonOwnerCompletedHiddenAndInvalidTodosAreRejected() {
        addTask(3L, "TASK-003", 2L, "核对复测进度", 8L, "ASSIGNED", List.of(803L));
        addTask(4L, "TASK-004", 2L, "已完成任务", 8L, "COMPLETED", List.of(803L));
        addTask(5L, "TASK-005", 2L, "隐藏任务", 8L, "ASSIGNED", List.of(819L));

        assertBusinessError(() -> service.upsert(u002, 3L,
            new WorkbenchDtos.PersonalTodoRequest("不是负责人", null), "req"),
            ErrorCode.FORBIDDEN);
        assertBusinessError(() -> service.upsert(u008, 1L,
            new WorkbenchDtos.PersonalTodoRequest("任务负责人是别人", null), "req"),
            ErrorCode.FORBIDDEN);
        assertBusinessError(() -> service.upsert(u008, 4L,
            new WorkbenchDtos.PersonalTodoRequest("任务已完成", null), "req"),
            ErrorCode.CONFLICT);
        assertBusinessError(() -> service.upsert(u008, 5L,
            new WorkbenchDtos.PersonalTodoRequest("任务来源隐藏", null), "req"),
            ErrorCode.NOT_FOUND);
        assertBusinessError(() -> service.upsert(admin, 3L,
            new WorkbenchDtos.PersonalTodoRequest("管理员", null), "req"),
            ErrorCode.FORBIDDEN);
        assertBusinessError(() -> service.upsert(disabled, 3L,
            new WorkbenchDtos.PersonalTodoRequest("停用账号", null), "req"),
            ErrorCode.FORBIDDEN);
        assertBusinessError(() -> service.upsert(u008, 3L,
            new WorkbenchDtos.PersonalTodoRequest(" ", null), "req"),
            ErrorCode.VALIDATION_ERROR);
        assertBusinessError(() -> service.upsert(u008, 3L,
            new WorkbenchDtos.PersonalTodoRequest("x".repeat(81), null), "req"),
            ErrorCode.VALIDATION_ERROR);

        assertThat(store.listPersonalTodosByUser(8L)).isEmpty();
        assertThat(audit.entries()).isEmpty();

        service.upsert(u008, 3L, new WorkbenchDtos.PersonalTodoRequest("可删除", null), "req");
        assertBusinessError(() -> service.delete(u002, 3L, "req"), ErrorCode.FORBIDDEN);
        assertBusinessError(() -> service.delete(u008, 4L, "req"), ErrorCode.CONFLICT);
        assertThat(store.listPersonalTodosByUser(8L)).hasSize(1);
    }

    private void addTask(long id, String code, long eventId, String text, long ownerId,
                         String status, List<Long> sourceIds) {
        WbTask task = new WbTask();
        task.setId(id);
        task.setCode(code);
        task.setEventId(eventId);
        task.setTaskText(text);
        task.setOwnerId(ownerId);
        task.setStatus(status);
        task.setDueText("");
        task.setCreatedAt(LocalDateTime.parse("2026-11-03T09:00:00"));
        task.setUpdatedAt(LocalDateTime.parse("2026-11-03T09:00:00"));
        store.putTask(task);
        int order = 0;
        for (Long messageId : sourceIds) {
            store.putTaskSource(id, messageId, order++);
        }
    }

    private static void assertBusinessError(ThrowingCallable callable, ErrorCode code) {
        assertThatThrownBy(callable).isInstanceOfSatisfying(BusinessException.class,
            e -> assertThat(e.code()).isEqualTo(code));
    }
}
