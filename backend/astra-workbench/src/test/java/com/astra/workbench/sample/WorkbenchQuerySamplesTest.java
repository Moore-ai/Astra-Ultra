package com.astra.workbench.sample;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.MessageQuery;
import com.astra.workbench.api.WorkbenchQueryService;
import com.astra.workbench.testsupport.InMemoryMessageQuery;
import com.astra.workbench.testsupport.SeedFixture;
import java.util.Set;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;

/** Agent-facing invocation and assertion samples for WorkbenchQueryService. */
class WorkbenchQuerySamplesTest {
    private final SeedFixture seed = SeedFixture.seedSample();
    private final InMemoryMessageQuery messages = new InMemoryMessageQuery(seed);
    private final WorkbenchQueryService query = new SampleWorkbenchQueryService(seed, messages);
    private final CurrentUser u008 = seed.user(8);
    private final CurrentUser u002 = seed.user(2);
    private final CurrentUser u001 = seed.user(1);
    private final CurrentUser admin = seed.user(21);
    private final CurrentUser disabled = seed.user(19);

    @Test
    void analyzeEvent2ForU008ReturnsOnlyVisibleFacts() {
        WorkbenchQueryService.Event event = query.analyzeEvent(u008, 2);

        assertThat(event.id()).isEqualTo(2);
        assertThat(event.code()).isEqualTo("YS-1102");
        assertThat(event.title()).isEqualTo("高新区产业园三条专线中断");
        assertThat(event.evidenceMessageIds()).containsExactly(660L, 803L, 814L);
        assertThat(event.evidenceMessageIds()).doesNotContain(532L, 809L, 819L);
        assertThat(event.progressSummary()).isEqualTo("监控侧确认接续后正常，三条专线均通过复测。");
        assertThat(event.progressSummary())
            .doesNotContain("三家企业共四次来电", "已安排客户经理逐家回访", "仅隐藏会话可见");
        assertThat(event.nextStep()).isEqualTo("三条专线复测是否完成");

        assertThat(event.questions()).hasSize(1);
        WorkbenchQueryService.Question question = event.questions().get(0);
        assertThat(question.id()).isEqualTo(20);
        assertThat(question.code()).isEqualTo("Q-101");
        assertThat(question.title()).isEqualTo("三条专线复测是否完成");
        assertThat(question.eventId()).isEqualTo(2L);
        assertThat(question.assigneeId()).isEqualTo(8L);
        assertThat(question.status()).isEqualTo("OPEN");
        assertThat(question.sourceMessageIds()).containsExactly(803L, 814L);

        assertThat(event.tasks()).hasSize(1);
        WorkbenchQueryService.Task task = event.tasks().get(0);
        assertThat(task.id()).isEqualTo(1);
        assertThat(task.code()).isEqualTo("TASK-001");
        assertThat(task.text()).isEqualTo("核实三条专线共同段");
        assertThat(task.ownerId()).isEqualTo(11L);
        assertThat(task.status()).isEqualTo("COMPLETED");
        assertThat(task.dueText()).isEmpty();
        assertThat(task.sourceMessageIds()).containsExactly(586L, 660L);

        // Agent fetches evidence text with MessageQuery only within the clipped id set.
        Set<Long> evidenceIds = Set.copyOf(event.evidenceMessageIds());
        assertThat(messages.findVisible(u008, evidenceIds).keySet())
            .containsExactlyInAnyOrderElementsOf(evidenceIds);
        assertThat(messages.findVisible(u008, evidenceIds).get(803L).content()).contains("接续完成");
        assertThat(messages.findVisible(u008, Set.of(532L, 809L, 819L))).isEmpty();
    }

    @Test
    void analyzeEvent2ForU002IncludesConversation6EvidenceAndSecondTask() {
        WorkbenchQueryService.Event event = query.analyzeEvent(u002, 2);

        assertThat(event.evidenceMessageIds()).containsExactly(532L, 660L, 803L, 809L, 814L, 819L);
        assertThat(event.progressSummary()).isEqualTo("三条线路复测通过，已安排客户经理逐家回访。");
        assertThat(event.questions()).extracting(WorkbenchQueryService.Question::id)
            .containsExactly(20L);
        assertThat(event.questions().get(0).sourceMessageIds()).containsExactly(803L, 814L, 819L);
        assertThat(event.tasks()).extracting(WorkbenchQueryService.Task::id)
            .containsExactly(1L, 2L);
        assertThat(event.tasks().get(1).sourceMessageIds()).containsExactly(819L, 1768L);
    }

    @Test
    void requireQuestion20ReturnsVisibleSourcesAndVisibleEvent() {
        WorkbenchQueryService.Question question = query.requireQuestion(u008, 20);

        assertThat(question.id()).isEqualTo(20);
        assertThat(question.code()).isEqualTo("Q-101");
        assertThat(question.questionText()).isEqualTo("客户在等，三条都复测了吗？");
        assertThat(question.eventId()).isEqualTo(2L);
        assertThat(question.assigneeId()).isEqualTo(8L);
        assertThat(question.status()).isEqualTo("OPEN");
        assertThat(question.sourceMessageIds()).containsExactly(803L, 814L);
    }

    @Test
    void independentQuestionIsDirectlyAccessible() {
        WorkbenchQueryService.Question question = query.requireQuestion(u008, 24);

        assertThat(question.id()).isEqualTo(24);
        assertThat(question.code()).isEqualTo("Q-105");
        assertThat(question.eventId()).isNull();
        assertThat(question.assigneeId()).isEqualTo(8L);
        assertThat(question.status()).isEqualTo("REPLIED");
        assertThat(question.sourceMessageIds()).containsExactly(803L);
    }

    @Test
    void hiddenQuestionAndHiddenParentEventDoNotLeak() {
        assertBusinessError(() -> query.requireQuestion(u008, 23), ErrorCode.NOT_FOUND);
        WorkbenchQueryService.Question visibleToMember = query.requireQuestion(u002, 23);
        assertThat(visibleToMember.eventId()).isNull();
        assertThat(visibleToMember.sourceMessageIds()).containsExactly(189L);

        // Q-901 is visible to its assignee U008 through the no-source rule, but event 901 is not.
        WorkbenchQueryService.Question masked = query.requireQuestion(u008, 901);
        assertThat(masked.id()).isEqualTo(901);
        assertThat(masked.eventId()).isNull();
        assertThat(masked.sourceMessageIds()).isEmpty();
        assertBusinessError(() -> query.analyzeEvent(u008, 901), ErrorCode.NOT_FOUND);

        // U002 is a member of conversation 6, so event 901 is visible, but Q-901 is not.
        WorkbenchQueryService.Event event = query.analyzeEvent(u002, 901);
        assertThat(event.evidenceMessageIds()).containsExactly(819L);
        assertThat(event.questions()).isEmpty();
        assertThat(event.tasks()).isEmpty();
        assertBusinessError(() -> query.requireQuestion(u002, 901), ErrorCode.NOT_FOUND);

        assertBusinessError(() -> query.requireQuestion(u008, 9999), ErrorCode.NOT_FOUND);
        assertBusinessError(() -> query.analyzeEvent(u008, 9999), ErrorCode.NOT_FOUND);
    }

    @Test
    void adminDisabledAndNonMemberActorsAreRejected() {
        assertBusinessError(() -> query.analyzeEvent(admin, 2), ErrorCode.FORBIDDEN);
        assertBusinessError(() -> query.requireQuestion(admin, 20), ErrorCode.FORBIDDEN);
        assertBusinessError(() -> query.analyzeEvent(disabled, 2), ErrorCode.FORBIDDEN);
        assertBusinessError(() -> query.requireQuestion(u001, 24), ErrorCode.NOT_FOUND);
    }

    private static void assertBusinessError(ThrowingCallable callable, ErrorCode code) {
        assertThatThrownBy(callable).isInstanceOfSatisfying(BusinessException.class,
            e -> assertThat(e.code()).isEqualTo(code));
    }
}
