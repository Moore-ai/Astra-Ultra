package com.astra.workbench.testsupport;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.MessageCommand;
import com.astra.core.api.MessageQuery;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.Supplier;

/**
 * Test double for MessageCommand.send with client-key binding, short-window fingerprint replay and
 * conflict detection. It does not use MySQL/Redis or prove core's real BR-13 implementation.
 */
public final class InMemoryMessageCommand implements MessageCommand {
    private static final Duration DEDUPE_WINDOW = Duration.ofSeconds(60);
    private static final Supplier<Instant> DEFAULT_CLOCK = () -> Instant.parse("2026-12-29T02:00:00Z");

    private record Attempt(String fingerprint, Instant at, MessageQuery.Message message) {}

    private final SeedFixture fixture;
    private final Supplier<Instant> clock;
    private final Map<String, Attempt> byClientKey = new HashMap<>();
    private final Map<String, Attempt> byFingerprint = new HashMap<>();

    public InMemoryMessageCommand(SeedFixture fixture) {
        this(fixture, DEFAULT_CLOCK);
    }

    public InMemoryMessageCommand(SeedFixture fixture, Supplier<Instant> clock) {
        this.fixture = fixture;
        this.clock = clock;
    }

    @Override
    public Result send(CurrentUser actor, Send command) {
        requireWritable(actor, command);
        if (command.content() == null || command.content().isBlank()) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "消息正文不能为空");
        }
        if (command.content().length() > 2000) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "消息正文不能超过 2000 字");
        }
        if (command.intent() == null || command.intent().isBlank()) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "intent 不能为空");
        }
        validateReplyTo(actor, command);
        validateMentions(command);

        String key = command.idempotencyKey();
        if (key != null && key.isBlank()) {
            key = null;
        }
        String compositeKey = actor.userId() + ":" + command.conversationId() + ":" + key;
        String fingerprint = fingerprint(actor, command);
        Instant now = clock.get();

        if (key != null && byClientKey.containsKey(compositeKey)) {
            Attempt existing = byClientKey.get(compositeKey);
            if (!existing.fingerprint().equals(fingerprint)) {
                throw new BusinessException(ErrorCode.CONFLICT, "幂等键已用于不同的请求内容");
            }
            return new Result(existing.message(), true);
        }

        Attempt recent = byFingerprint.get(fingerprint);
        if (recent != null && Duration.between(recent.at(), now).abs().compareTo(DEDUPE_WINDOW) <= 0) {
            return new Result(recent.message(), true);
        }

        long id = fixture.newMessageId();
        MessageQuery.Message message = new MessageQuery.Message(
            id,
            String.format("MA%06d", id),
            command.conversationId(),
            actor.userId(),
            actor.name(),
            command.content(),
            OffsetDateTime.ofInstant(now, ZoneOffset.ofHours(8)),
            command.replyToMessageId(),
            Set.copyOf(new TreeSet<>(command.mentionedUserIds())));
        fixture.putMessage(message);
        Attempt attempt = new Attempt(fingerprint, now, message);
        byFingerprint.put(fingerprint, attempt);
        if (key != null) {
            byClientKey.put(compositeKey, attempt);
        }
        return new Result(message, false);
    }

    private void requireWritable(CurrentUser actor, Send command) {
        if (actor == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "未登录");
        }
        if (actor.role() == CurrentUser.Role.ADMIN) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "管理员不能发送业务消息");
        }
        if (actor.status() != CurrentUser.AccountStatus.ACTIVE) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "账号不可用");
        }
        if (command == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "请求不能为空");
        }
        if (!fixture.isMember(command.conversationId(), actor.userId())) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "会话不存在或不可写");
        }
    }

    private void validateReplyTo(CurrentUser actor, Send command) {
        if (command.replyToMessageId() == null) {
            return;
        }
        MessageQuery.Message target = fixture.message(command.replyToMessageId());
        if (target == null || target.conversationId() != command.conversationId()
            || !fixture.isMember(target.conversationId(), actor.userId())) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "引用消息不存在或不可见");
        }
    }

    private void validateMentions(Send command) {
        for (Long mentioned : command.mentionedUserIds()) {
            CurrentUser user = fixture.user(mentioned);
            if (user == null || user.status() != CurrentUser.AccountStatus.ACTIVE
                || user.role() == CurrentUser.Role.ADMIN
                || !fixture.isMember(command.conversationId(), mentioned)) {
                throw new BusinessException(ErrorCode.VALIDATION_ERROR, "被提及用户不是会话内的活跃业务成员");
            }
        }
    }

    private String fingerprint(CurrentUser actor, Send command) {
        Set<Long> mentions = new LinkedHashSet<>(new TreeSet<>(command.mentionedUserIds()));
        return actor.userId() + "|" + command.conversationId() + "|"
            + (command.replyToMessageId() == null ? 0 : command.replyToMessageId()) + "|"
            + command.content() + "|" + mentions + "|" + command.intent();
    }

    /** Expose immutable view for assertions without allowing tests to mutate key bindings. */
    public Map<String, Long> clientKeyBindings() {
        Map<String, Long> bindings = new HashMap<>();
        byClientKey.forEach((key, attempt) -> bindings.put(key, attempt.message().id()));
        return Collections.unmodifiableMap(bindings);
    }

    public State snapshot() {
        return new State(new HashMap<>(byClientKey), new HashMap<>(byFingerprint));
    }

    public void restore(State state) {
        byClientKey.clear();
        byClientKey.putAll(state.byClientKey);
        byFingerprint.clear();
        byFingerprint.putAll(state.byFingerprint);
    }

    public static final class State {
        final Map<String, Attempt> byClientKey;
        final Map<String, Attempt> byFingerprint;

        State(Map<String, Attempt> byClientKey, Map<String, Attempt> byFingerprint) {
            this.byClientKey = byClientKey;
            this.byFingerprint = byFingerprint;
        }
    }
}
