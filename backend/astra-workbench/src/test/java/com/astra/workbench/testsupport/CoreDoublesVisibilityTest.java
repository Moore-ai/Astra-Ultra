package com.astra.workbench.testsupport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.ConversationQuery;
import com.astra.core.api.MessageCommand;
import com.astra.core.api.MessageQuery;
import com.astra.core.api.UserDirectoryQuery;
import com.astra.workbench.sample.SampleWorkbenchQueryService;
import java.time.OffsetDateTime;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;

/** M0 Core interface test doubles and visibility samples around event 2, question 20, conversation 4, message 803. */
class CoreDoublesVisibilityTest {
    private final SeedFixture seed = SeedFixture.seedSample();
    private final InMemoryMessageQuery messages = new InMemoryMessageQuery(seed);
    private final InMemoryConversationQuery conversations = new InMemoryConversationQuery(seed);
    private final CurrentUser u008 = seed.user(8);
    private final CurrentUser u001 = seed.user(1);
    private final CurrentUser admin = seed.user(21);
    private final CurrentUser disabled = seed.user(19);

    @Test
    void positiveSampleCanReadConversation4AndMessage803() {
        assertThat(conversations.requireReadable(u008, 4))
            .isEqualTo(new ConversationQuery.Conversation(4, "C004", "传输维护协同群"));
        assertThat(conversations.requireWritable(u008, 4).id()).isEqualTo(4);
        assertThat(conversations.visibleConversationIds(u008)).containsExactlyInAnyOrder(1L, 4L);

        assertThat(messages.findVisible(u008, Set.of(803L, 814L, 819L, 532L, 809L)).keySet())
            .containsExactlyInAnyOrder(803L, 814L);
        assertThat(messages.findVisible(u008, Set.of(803L)))
            .containsEntry(803L, seed.message(803));
        assertThat(seed.message(803).conversationId()).isEqualTo(4);
        assertThat(seed.message(803).content()).contains("接续完成");
    }

    @Test
    void hiddenEvidenceIsOmittedBeforeAggregation() {
        assertThat(messages.findVisible(u008, Set.of(819L, 532L, 809L, 1768L, 189L))).isEmpty();
        assertThat(messages.findVisible(u008, Set.of(803L, 819L))).containsOnlyKeys(803L);

        assertThat(messages.visibleMessages(u008, 4, Set.of(), null, null, 2))
            .extracting(MessageQuery.Message::id)
            .containsExactly(660L, 803L);
        assertThat(messages.visibleMessages(u008, 4, Set.of(586L, 803L, 814L), null, null, 10))
            .extracting(MessageQuery.Message::id)
            .containsExactly(586L, 803L);
        OffsetDateTime from = OffsetDateTime.parse("2026-11-03T11:00:00+08:00");
        assertThat(messages.visibleMessages(u008, 4, Set.of(), from, null, 10))
            .extracting(MessageQuery.Message::id)
            .containsExactly(803L);

        assertBusinessError(
            () -> messages.visibleMessages(u008, 4, Set.of(), null, null, 0), ErrorCode.VALIDATION_ERROR);
        assertBusinessError(
            () -> messages.visibleMessages(u008, 4, Set.of(), null, null, 101), ErrorCode.VALIDATION_ERROR);
        assertThat(messages.visibleMessages(u008, 6, Set.of(), null, null, 10)).isEmpty();
    }

    @Test
    void nonMemberAdminAndDisabledActorAreRejected() {
        assertThat(conversations.visibleConversationIds(u001)).containsExactlyInAnyOrder(1L, 6L);
        assertBusinessError(() -> conversations.requireReadable(u001, 4), ErrorCode.NOT_FOUND);
        assertBusinessError(() -> conversations.requireWritable(u001, 4), ErrorCode.NOT_FOUND);
        assertBusinessError(() -> conversations.requireReadable(u008, 6), ErrorCode.NOT_FOUND);

        assertBusinessError(() -> conversations.visibleConversationIds(admin), ErrorCode.FORBIDDEN);
        assertBusinessError(() -> conversations.requireReadable(admin, 4), ErrorCode.FORBIDDEN);
        assertBusinessError(() -> conversations.requireReadable(disabled, 4), ErrorCode.FORBIDDEN);
        assertThat(messages.findVisible(disabled, Set.of(189L))).isEmpty();
        assertThat(messages.findVisible(admin, Set.of(803L))).isEmpty();

        // Independent Q-105 is visible to U008 via source 803, but not to non-member U001.
        var query = new SampleWorkbenchQueryService(seed, messages);
        assertThat(query.requireQuestion(u008, 24).code()).isEqualTo("Q-105");
        assertBusinessError(() -> query.requireQuestion(u001, 24), ErrorCode.NOT_FOUND);
    }

    @Test
    void duplicateReplyReplayReturnsOriginalMessageAndConflictsReturn409() {
        InMemoryMessageCommand command = new InMemoryMessageCommand(seed);
        int before = seed.messages().size();
        MessageCommand.Send send = new MessageCommand.Send(
            4, "三条专线已复测通过，请客户确认。", 803L, Set.of(), "reply-key-1", "wb:20:803");

        MessageCommand.Result first = command.send(u008, send);
        assertThat(first.deduplicated()).isFalse();
        assertThat(first.message().id()).isGreaterThan(10000L);
        assertThat(seed.messages()).hasSize(before + 1);

        // Workbench binds one reply only for a newly created message; replay is detected by deduplicated=true.
        SeedFixture.Reply reply = seed.bindReply(20, first.message().id(), u008.userId());
        MessageCommand.Result replay = command.send(u008, new MessageCommand.Send(
            4, "三条专线已复测通过，请客户确认。", 803L, Set.of(), "reply-key-1", "wb:20:803"));
        assertThat(replay.deduplicated()).isTrue();
        assertThat(replay.message().id()).isEqualTo(reply.messageId());
        assertThat(seed.messages()).hasSize(before + 1);
        assertThat(seed.replies()).hasSize(1);

        // Reusing the key for another question or different text is a conflict, never a silent re-bind.
        assertBusinessError(() -> command.send(u008, new MessageCommand.Send(
            4, "三条专线已复测通过，请客户确认。", 803L, Set.of(), "reply-key-1", "wb:24:803")),
            ErrorCode.CONFLICT);
        assertBusinessError(() -> command.send(u008, new MessageCommand.Send(
            4, "不同正文", 803L, Set.of(), "reply-key-1", "wb:20:803")), ErrorCode.CONFLICT);
        assertThat(seed.messages()).hasSize(before + 1);
    }

    @Test
    void noKeyWindowReplayAndInvalidSendsAreRejected() {
        AtomicReference<java.time.Instant> now =
            new AtomicReference<>(java.time.Instant.parse("2026-12-29T02:00:00Z"));
        InMemoryMessageCommand command = new InMemoryMessageCommand(seed, now::get);
        int before = seed.messages().size();

        MessageCommand.Result first = command.send(u008, new MessageCommand.Send(
            4, "无键重复消息", null, Set.of(), null, "chat"));
        MessageCommand.Result replayWithinWindow = command.send(u008, new MessageCommand.Send(
            4, "无键重复消息", null, Set.of(), null, "chat"));
        assertThat(first.deduplicated()).isFalse();
        assertThat(replayWithinWindow.deduplicated()).isTrue();
        assertThat(replayWithinWindow.message().id()).isEqualTo(first.message().id());

        now.set(now.get().plusSeconds(61));
        MessageCommand.Result afterWindow = command.send(u008, new MessageCommand.Send(
            4, "无键重复消息", null, Set.of(), null, "chat"));
        assertThat(afterWindow.deduplicated()).isFalse();
        assertThat(afterWindow.message().id()).isNotEqualTo(first.message().id());
        assertThat(seed.messages()).hasSize(before + 2);

        assertBusinessError(() -> command.send(u001, new MessageCommand.Send(
            4, "非成员", null, Set.of(), "k-non", "chat")), ErrorCode.NOT_FOUND);
        assertBusinessError(() -> command.send(u008, new MessageCommand.Send(
            4, "非法引用", 819L, Set.of(), "k-hidden", "wb:20:819")), ErrorCode.NOT_FOUND);
        assertThat(seed.messages()).hasSize(before + 2);
    }

    @Test
    void currentUserAndDirectoryStubsMatchFixture() {
        var provider = new InMemoryCurrentUserProvider(seed, u008);
        assertThat(provider.requireCurrent()).isEqualTo(u008);
        assertThat(provider.requireActive(8)).isEqualTo(u008);
        assertBusinessError(() -> provider.requireActive(19), ErrorCode.FORBIDDEN);
        assertBusinessError(() -> provider.requireActive(999), ErrorCode.UNAUTHORIZED);
        assertBusinessError(() -> new InMemoryCurrentUserProvider(seed, null).requireCurrent(),
            ErrorCode.UNAUTHORIZED);

        var directory = new InMemoryUserDirectoryQuery(seed);
        UserDirectoryQuery.User user = directory.requireActiveBusinessUser(u008, 8);
        assertThat(user.id()).isEqualTo(8);
        assertThat(user.name()).isEqualTo("张涛");
        assertThat(user.departmentName()).isEqualTo("网络监控中心");
        assertBusinessError(() -> directory.requireActiveBusinessUser(u008, 19), ErrorCode.FORBIDDEN);
        assertBusinessError(() -> directory.requireActiveBusinessUser(u008, 21), ErrorCode.FORBIDDEN);
        assertBusinessError(() -> directory.requireActiveBusinessUser(u008, 999), ErrorCode.NOT_FOUND);
        assertThat(directory.findUsers(u008, Set.of(8L, 11L, 999L)).keySet())
            .containsExactlyInAnyOrder(8L, 11L);
    }

    private static void assertBusinessError(ThrowingCallable callable, ErrorCode code) {
        assertThatThrownBy(callable).isInstanceOfSatisfying(BusinessException.class,
            e -> assertThat(e.code()).isEqualTo(code));
    }
}
