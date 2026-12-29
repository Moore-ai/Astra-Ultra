package com.astra.workbench.sample;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.AuditAction;
import com.astra.core.api.AuditService;
import com.astra.core.api.AuditTarget;
import com.astra.workbench.api.QuestionCommandService;
import com.astra.workbench.api.WorkbenchQueryService;
import com.astra.workbench.testsupport.InMemoryMessageQuery;
import com.astra.workbench.testsupport.InMemoryUserDirectoryQuery;
import com.astra.workbench.testsupport.RecordingAuditService;
import com.astra.workbench.testsupport.SeedFixture;
import java.util.List;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;

/** Agent-facing invocation and assertion samples for QuestionCommandService.create. */
class QuestionCommandSamplesTest {
    private final SeedFixture seed = SeedFixture.seedSample();
    private final RecordingAuditService audit = new RecordingAuditService();
    private final QuestionCommandService questions = new SampleQuestionCommandService(
        seed, new InMemoryMessageQuery(seed), new InMemoryUserDirectoryQuery(seed), audit);
    private final CurrentUser u008 = seed.user(8);
    private final CurrentUser admin = seed.user(21);
    private final CurrentUser disabled = seed.user(19);

    @Test
    void createQuestionOnEvent2UsesActorAsAskerAndAudits() {
        WorkbenchQueryService.Question created = questions.create(u008,
            new QuestionCommandService.Create(2L, "核对复测回单", "三条专线复测回单是否齐全？",
                8L, List.of(803L, 814L)));

        assertThat(created.id()).isEqualTo(1001L);
        assertThat(created.code()).isEqualTo("Q-1001");
        assertThat(created.title()).isEqualTo("核对复测回单");
        assertThat(created.questionText()).isEqualTo("三条专线复测回单是否齐全？");
        assertThat(created.eventId()).isEqualTo(2L);
        assertThat(created.assigneeId()).isEqualTo(8L);
        assertThat(created.status()).isEqualTo("OPEN");
        assertThat(created.sourceMessageIds()).containsExactly(803L, 814L);

        SeedFixture.Question stored = seed.question(1001L);
        assertThat(stored).isNotNull();
        assertThat(stored.askedBy()).isEqualTo(8L);
        assertThat(seed.questions()).hasSize(5);

        assertThat(audit.entries()).hasSize(1);
        RecordingAuditService.Recorded recorded = audit.entries().get(0);
        assertThat(recorded.actor().userId()).isEqualTo(8L);
        AuditService.Entry entry = recorded.entry();
        assertThat(entry.actionType()).isEqualTo(AuditAction.QUESTION_CREATED);
        assertThat(entry.targetType()).isEqualTo(AuditTarget.QUESTION);
        assertThat(entry.targetId()).isEqualTo(1001L);
        assertThat(entry.targetCode()).isEqualTo("Q-1001");
        assertThat(entry.summary()).doesNotContain("三条专线复测回单是否齐全");
        assertThat(entry.result()).isEqualTo(AuditService.Result.SUCCESS);
        assertThat(entry.requestId()).isEqualTo("req-sample");
    }

    @Test
    void createWithoutAssigneeStartsUnclaimedAndIndependentQuestionIsAllowed() {
        WorkbenchQueryService.Question created = questions.create(u008,
            new QuestionCommandService.Create(null, "独立问题样例", "没有父事件的问题正文",
                null, List.of(803L)));

        assertThat(created.id()).isEqualTo(1001L);
        assertThat(created.code()).isEqualTo("Q-1001");
        assertThat(created.eventId()).isNull();
        assertThat(created.assigneeId()).isNull();
        assertThat(created.status()).isEqualTo("UNCLAIMED");
        assertThat(created.sourceMessageIds()).containsExactly(803L);
        assertThat(seed.question(1001L).askedBy()).isEqualTo(8L);
        assertThat(seed.question(1001L).eventId()).isNull();
        assertThat(audit.entries()).hasSize(1);
    }

    @Test
    void hiddenEventAndHiddenSourceAreRejectedWithoutWrites() {
        int before = seed.questions().size();

        assertBusinessError(() -> questions.create(u008,
            new QuestionCommandService.Create(901L, "父事件不可见", "正文", 8L, List.of(803L))),
            ErrorCode.NOT_FOUND);
        assertBusinessError(() -> questions.create(u008,
            new QuestionCommandService.Create(2L, "隐藏来源", "正文", 8L, List.of(819L))),
            ErrorCode.NOT_FOUND);
        assertBusinessError(() -> questions.create(u008,
            new QuestionCommandService.Create(2L, "混合来源", "正文", 8L, List.of(803L, 819L))),
            ErrorCode.NOT_FOUND);

        assertThat(seed.questions()).hasSize(before);
        assertThat(audit.entries()).isEmpty();
    }

    @Test
    void invalidAssigneeIsRejectedWithoutWrites() {
        int before = seed.questions().size();

        assertBusinessError(() -> questions.create(u008,
            new QuestionCommandService.Create(2L, "停用负责人", "正文", 19L, List.of(803L))),
            ErrorCode.FORBIDDEN);
        assertBusinessError(() -> questions.create(u008,
            new QuestionCommandService.Create(2L, "管理员负责人", "正文", 21L, List.of(803L))),
            ErrorCode.FORBIDDEN);
        assertBusinessError(() -> questions.create(u008,
            new QuestionCommandService.Create(2L, "不存在负责人", "正文", 999L, List.of(803L))),
            ErrorCode.NOT_FOUND);

        assertThat(seed.questions()).hasSize(before);
        assertThat(audit.entries()).isEmpty();
    }

    @Test
    void auditFailureRollsBackTheSampleQuestionWrite() {
        audit.failWith(new IllegalStateException("模拟审计写入失败"));

        assertThatThrownBy(() -> questions.create(u008,
            new QuestionCommandService.Create(2L, "审计失败", "正文", 8L, List.of(803L))))
            .isInstanceOf(IllegalStateException.class);

        assertThat(seed.questions()).hasSize(4);
        assertThat(seed.questions()).doesNotContainKey(1001L);
        assertThat(audit.entries()).isEmpty();
    }

    @Test
    void adminDisabledActorAndInvalidTextAreRejected() {
        int before = seed.questions().size();

        assertBusinessError(() -> questions.create(admin,
            new QuestionCommandService.Create(2L, "管理员", "正文", null, List.of(803L))),
            ErrorCode.FORBIDDEN);
        assertBusinessError(() -> questions.create(disabled,
            new QuestionCommandService.Create(2L, "停用账号", "正文", null, List.of(803L))),
            ErrorCode.FORBIDDEN);
        assertBusinessError(() -> questions.create(u008,
            new QuestionCommandService.Create(2L, " ", "正文", null, List.of(803L))),
            ErrorCode.VALIDATION_ERROR);
        assertBusinessError(() -> questions.create(u008,
            new QuestionCommandService.Create(2L, "标题", " ", null, List.of(803L))),
            ErrorCode.VALIDATION_ERROR);

        assertThat(seed.questions()).hasSize(before);
        assertThat(audit.entries()).isEmpty();
    }

    private static void assertBusinessError(ThrowingCallable callable, ErrorCode code) {
        assertThatThrownBy(callable).isInstanceOfSatisfying(BusinessException.class,
            e -> assertThat(e.code()).isEqualTo(code));
    }
}
