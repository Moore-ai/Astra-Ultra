package com.astra.workbench.sample;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.AuditAction;
import com.astra.core.api.AuditService;
import com.astra.core.api.AuditTarget;
import com.astra.workbench.api.TaskCommandService;
import com.astra.workbench.api.WorkbenchQueryService;
import com.astra.workbench.testsupport.InMemoryMessageQuery;
import com.astra.workbench.testsupport.InMemoryUserDirectoryQuery;
import com.astra.workbench.testsupport.RecordingAuditService;
import com.astra.workbench.testsupport.SeedFixture;
import java.util.List;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;

/** Agent-facing invocation and assertion samples for TaskCommandService.create. */
class TaskCommandSamplesTest {
    private final SeedFixture seed = SeedFixture.seedSample();
    private final RecordingAuditService audit = new RecordingAuditService();
    private final TaskCommandService tasks = new SampleTaskCommandService(
        seed, new InMemoryMessageQuery(seed), new InMemoryUserDirectoryQuery(seed), audit);
    private final CurrentUser u008 = seed.user(8);
    private final CurrentUser admin = seed.user(21);
    private final CurrentUser disabled = seed.user(19);

    @Test
    void createTaskOnEvent2AssignsOwnerAndAudits() {
        WorkbenchQueryService.Task created = tasks.create(u008,
            new TaskCommandService.Create(2L, "复核三条专线复测回单", 11L, "12月1日10点前",
                List.of(803L, 814L)));

        assertThat(created.id()).isEqualTo(1001L);
        assertThat(created.code()).isEqualTo("TASK-1001");
        assertThat(created.text()).isEqualTo("复核三条专线复测回单");
        assertThat(created.ownerId()).isEqualTo(11L);
        assertThat(created.status()).isEqualTo("ASSIGNED");
        assertThat(created.dueText()).isEqualTo("12月1日10点前");
        assertThat(created.sourceMessageIds()).containsExactly(803L, 814L);

        SeedFixture.Task stored = seed.task(1001L);
        assertThat(stored).isNotNull();
        assertThat(stored.eventId()).isEqualTo(2L);
        assertThat(stored.createdBy()).isEqualTo(8L);
        assertThat(seed.tasks()).hasSize(3);

        assertThat(audit.entries()).hasSize(1);
        RecordingAuditService.Recorded recorded = audit.entries().get(0);
        assertThat(recorded.actor().userId()).isEqualTo(8L);
        AuditService.Entry entry = recorded.entry();
        assertThat(entry.actionType()).isEqualTo(AuditAction.TASK_CREATED);
        assertThat(entry.targetType()).isEqualTo(AuditTarget.TASK);
        assertThat(entry.targetId()).isEqualTo(1001L);
        assertThat(entry.targetCode()).isEqualTo("TASK-1001");
        assertThat(entry.result()).isEqualTo(AuditService.Result.SUCCESS);
        assertThat(entry.requestId()).isEqualTo("req-sample");
    }

    @Test
    void createWithoutOwnerIsUnconfirmedAndEmptyDueTextMeansNoDueDate() {
        WorkbenchQueryService.Task created = tasks.create(u008,
            new TaskCommandService.Create(2L, "待认领的后续任务", null, "", List.of(803L)));

        assertThat(created.id()).isEqualTo(1001L);
        assertThat(created.ownerId()).isNull();
        assertThat(created.status()).isEqualTo("UNCONFIRMED");
        assertThat(created.dueText()).isEmpty();
        assertThat(created.sourceMessageIds()).containsExactly(803L);
        assertThat(seed.task(1001L).createdBy()).isEqualTo(8L);
        assertThat(audit.entries()).hasSize(1);

        audit.clearFailure();
        int before = seed.tasks().size();
        assertBusinessError(() -> tasks.create(u008,
            new TaskCommandService.Create(2L, "缺少期限空串", null, null, List.of(803L))),
            ErrorCode.VALIDATION_ERROR);
        assertThat(seed.tasks()).hasSize(before);
        assertThat(audit.entries()).hasSize(1);
    }

    @Test
    void hiddenEventHiddenSourceAndInvalidOwnerAreRejectedWithoutWrites() {
        int before = seed.tasks().size();

        assertBusinessError(() -> tasks.create(u008,
            new TaskCommandService.Create(901L, "隐藏事件", null, "", List.of(803L))),
            ErrorCode.NOT_FOUND);
        assertBusinessError(() -> tasks.create(u008,
            new TaskCommandService.Create(2L, "隐藏来源", null, "", List.of(819L))),
            ErrorCode.NOT_FOUND);
        assertBusinessError(() -> tasks.create(u008,
            new TaskCommandService.Create(2L, "混合来源", null, "", List.of(803L, 819L))),
            ErrorCode.NOT_FOUND);
        assertBusinessError(() -> tasks.create(u008,
            new TaskCommandService.Create(2L, "停用负责人", 19L, "", List.of(803L))),
            ErrorCode.FORBIDDEN);
        assertBusinessError(() -> tasks.create(u008,
            new TaskCommandService.Create(2L, "管理员负责人", 21L, "", List.of(803L))),
            ErrorCode.FORBIDDEN);
        assertBusinessError(() -> tasks.create(u008,
            new TaskCommandService.Create(2L, "不存在负责人", 999L, "", List.of(803L))),
            ErrorCode.NOT_FOUND);

        assertThat(seed.tasks()).hasSize(before);
        assertThat(audit.entries()).isEmpty();
    }

    @Test
    void auditFailureRollsBackTheSampleTaskWrite() {
        audit.failWith(new IllegalStateException("模拟审计写入失败"));

        assertThatThrownBy(() -> tasks.create(u008,
            new TaskCommandService.Create(2L, "审计失败任务", 8L, "", List.of(803L))))
            .isInstanceOf(IllegalStateException.class);

        assertThat(seed.tasks()).hasSize(2);
        assertThat(seed.tasks()).doesNotContainKey(1001L);
        assertThat(audit.entries()).isEmpty();
    }

    @Test
    void adminDisabledActorAndBlankTextAreRejected() {
        int before = seed.tasks().size();

        assertBusinessError(() -> tasks.create(admin,
            new TaskCommandService.Create(2L, "管理员", null, "", List.of(803L))),
            ErrorCode.FORBIDDEN);
        assertBusinessError(() -> tasks.create(disabled,
            new TaskCommandService.Create(2L, "停用账号", null, "", List.of(803L))),
            ErrorCode.FORBIDDEN);
        assertBusinessError(() -> tasks.create(u008,
            new TaskCommandService.Create(2L, " ", null, "", List.of(803L))),
            ErrorCode.VALIDATION_ERROR);

        assertThat(seed.tasks()).hasSize(before);
        assertThat(audit.entries()).isEmpty();
    }

    private static void assertBusinessError(ThrowingCallable callable, ErrorCode code) {
        assertThatThrownBy(callable).isInstanceOfSatisfying(BusinessException.class,
            e -> assertThat(e.code()).isEqualTo(code));
    }
}
