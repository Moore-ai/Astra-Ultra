package com.astra.workbench.query;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.ConversationQuery;
import com.astra.core.api.MessageQuery;
import com.astra.core.api.UserDirectoryQuery;
import com.astra.workbench.api.WorkbenchQueryService;
import com.astra.workbench.store.WorkbenchStore;
import com.astra.workbench.store.entity.WbEvent;
import com.astra.workbench.store.entity.WbEventEvidence;
import com.astra.workbench.store.entity.WbPersonalTodo;
import com.astra.workbench.store.entity.WbQuestionReply;
import com.astra.workbench.store.entity.WbQuestionSourceMessage;
import com.astra.workbench.store.entity.WbQuestionThread;
import com.astra.workbench.store.entity.WbTask;
import com.astra.workbench.store.entity.WbTaskSourceMessage;
import com.astra.workbench.web.dto.WorkbenchDtos;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.stereotype.Service;

/**
 * Workbench read model and visibility clipping. All wb_* data is clipped against core readable
 * messages before search, counting, pagination and detail assembly; no chat/iam table is queried.
 */
@Service
public class WorkbenchReadModel {
    private final WorkbenchStore store;
    private final MessageQuery messageQuery;
    private final ConversationQuery conversationQuery;
    private final UserDirectoryQuery userDirectory;

    public WorkbenchReadModel(WorkbenchStore store, MessageQuery messageQuery,
                              ConversationQuery conversationQuery, UserDirectoryQuery userDirectory) {
        this.store = store;
        this.messageQuery = messageQuery;
        this.conversationQuery = conversationQuery;
        this.userDirectory = userDirectory;
    }

    public WorkbenchDtos.EventPage listEvents(CurrentUser actor, String filter, String q, int page,
                                              int pageSize) {
        WorkbenchSupport.requireBusinessActor(actor);
        WorkbenchSupport.validatePage(page, pageSize);
        String normalizedFilter = filter == null || filter.isBlank() ? "mine" : filter.trim();
        if (!List.of("mine", "other", "all").contains(normalizedFilter)) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "filter 只能是 mine、other 或 all");
        }
        String keyword = WorkbenchSupport.normalizeQuery(q);
        Snapshot snapshot = snapshot(actor);

        List<Row> rows = new ArrayList<>();
        for (WbEvent event : snapshot.events.values()) {
            if (!snapshot.eventVisible(event)) {
                continue;
            }
            rows.add(eventRow(actor, snapshot, event));
        }
        for (WbQuestionThread question : snapshot.questions.values()) {
            if (!snapshot.questionVisible(question)) {
                continue;
            }
            WbEvent parent = question.getEventId() == null ? null : snapshot.events.get(question.getEventId());
            if (parent != null && snapshot.eventVisible(parent)) {
                continue;
            }
            rows.add(questionRow(actor, snapshot, question));
        }
        if (!keyword.isEmpty()) {
            rows.removeIf(row -> !row.searchText.contains(keyword));
        }

        int mine = 0;
        int other = 0;
        int pending = 0;
        for (Row row : rows) {
            if (row.related) {
                mine++;
            } else {
                other++;
            }
            if (row.pending) {
                pending++;
            }
        }
        WorkbenchDtos.Counts counts = new WorkbenchDtos.Counts(mine, other, mine + other, pending);

        List<Row> filtered = new ArrayList<>();
        for (Row row : rows) {
            if (normalizedFilter.equals("all")
                || (normalizedFilter.equals("mine") && row.related)
                || (normalizedFilter.equals("other") && !row.related)) {
                filtered.add(row);
            }
        }
        filtered.sort(ROW_ORDER);
        long total = filtered.size();
        List<WorkbenchDtos.EventSummary> items = new ArrayList<>();
        for (Row row : WorkbenchSupport.slice(filtered, page, pageSize)) {
            items.add(row.summary);
        }
        return new WorkbenchDtos.EventPage(List.copyOf(items), page, pageSize, total, counts);
    }

    public WorkbenchDtos.WorkbenchDetail getItem(CurrentUser actor, String itemType, long itemId) {
        WorkbenchSupport.requireBusinessActor(actor);
        if (WorkbenchDtos.ITEM_EVENT.equals(itemType)) {
            Snapshot snapshot = snapshot(actor);
            WbEvent event = snapshot.events.get(itemId);
            if (event == null || !snapshot.eventVisible(event)) {
                throw new BusinessException(ErrorCode.NOT_FOUND, "事件不存在或不可见");
            }
            return eventDetail(actor, snapshot, event);
        }
        if (WorkbenchDtos.ITEM_QUESTION.equals(itemType)) {
            Snapshot snapshot = snapshot(actor);
            WbQuestionThread question = snapshot.questions.get(itemId);
            if (question == null || !snapshot.questionVisible(question)) {
                throw new BusinessException(ErrorCode.NOT_FOUND, "问题不存在或不可见");
            }
            return questionDetail(actor, snapshot, question);
        }
        throw new BusinessException(ErrorCode.VALIDATION_ERROR, "itemType 只能是 event 或 question");
    }

    public WorkbenchDtos.ConversationQuestionPage listConversationQuestions(
        CurrentUser actor, long conversationId, int page, int pageSize) {
        WorkbenchSupport.requireBusinessActor(actor);
        WorkbenchSupport.validatePage(page, pageSize);
        conversationQuery.requireReadable(actor, conversationId);
        Snapshot snapshot = snapshot(actor);

        List<WorkbenchDtos.ConversationQuestionItem> items = new ArrayList<>();
        for (WbQuestionThread question : snapshot.questions.values()) {
            if (!snapshot.questionVisible(question)) {
                continue;
            }
            List<Long> sourceInConversation = new ArrayList<>();
            for (Long messageId : snapshot.visibleQuestionSources(question)) {
                MessageQuery.Message message = snapshot.visibleMessages.get(messageId);
                if (message != null && message.conversationId() == conversationId) {
                    sourceInConversation.add(messageId);
                }
            }
            List<Long> replyInConversation = new ArrayList<>();
            for (WbQuestionReply reply : snapshot.repliesByQuestion.getOrDefault(question.getId(), List.of())) {
                MessageQuery.Message message = snapshot.visibleMessages.get(reply.getMessageId());
                if (message != null && message.conversationId() == conversationId) {
                    replyInConversation.add(reply.getMessageId());
                }
            }
            if (sourceInConversation.isEmpty() && replyInConversation.isEmpty()) {
                continue;
            }
            Long eventId = null;
            if (question.getEventId() != null) {
                WbEvent parent = snapshot.events.get(question.getEventId());
                if (parent != null && snapshot.eventVisible(parent)) {
                    eventId = parent.getId();
                }
            }
            Collections.sort(replyInConversation);
            items.add(new WorkbenchDtos.ConversationQuestionItem(question.getId(), question.getCode(),
                question.getTitle(), question.getStatus(), eventId, List.copyOf(replyInConversation)));
        }
        items.sort(Comparator.comparingLong(WorkbenchDtos.ConversationQuestionItem::id).reversed());
        long total = items.size();
        return new WorkbenchDtos.ConversationQuestionPage(
            WorkbenchSupport.slice(items, page, pageSize), page, pageSize, total);
    }

    public WorkbenchQueryService.Event analyzeEvent(CurrentUser actor, long eventId) {
        WorkbenchSupport.requireBusinessActor(actor);
        Snapshot snapshot = snapshot(actor);
        WbEvent event = snapshot.events.get(eventId);
        if (event == null || !snapshot.eventVisible(event)) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "事件不存在或不可见");
        }
        List<WorkbenchQueryService.Question> questions = new ArrayList<>();
        for (WbQuestionThread question : snapshot.attachedQuestions(event.getId())) {
            if (!snapshot.questionVisible(question)) {
                continue;
            }
            questions.add(toApiQuestion(snapshot, question, event.getId()));
        }
        List<WorkbenchQueryService.Task> tasks = new ArrayList<>();
        for (WbTask task : snapshot.attachedTasks(event.getId())) {
            if (!snapshot.taskVisible(task)) {
                continue;
            }
            tasks.add(toApiTask(snapshot, task));
        }
        List<Long> evidenceIds = new ArrayList<>();
        for (WbEventEvidence evidence : snapshot.evidenceByEvent.getOrDefault(event.getId(), List.of())) {
            if (snapshot.visibleMessages.containsKey(evidence.getMessageId())) {
                evidenceIds.add(evidence.getMessageId());
            }
        }
        return new WorkbenchQueryService.Event(event.getId(), event.getCode(), event.getTitle(),
            snapshot.progressSummary(event), snapshot.nextStep(event), List.copyOf(questions),
            List.copyOf(tasks), List.copyOf(evidenceIds));
    }

    public WorkbenchQueryService.Question requireQuestion(CurrentUser actor, long questionId) {
        WorkbenchSupport.requireBusinessActor(actor);
        Snapshot snapshot = snapshot(actor);
        WbQuestionThread question = snapshot.questions.get(questionId);
        if (question == null || !snapshot.questionVisible(question)) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "问题不存在或不可见");
        }
        Long visibleEventId = snapshot.visibleEventId(question);
        return new WorkbenchQueryService.Question(question.getId(), question.getCode(), question.getTitle(),
            question.getQuestionText(), visibleEventId, question.getAssigneeId(), question.getStatus(),
            snapshot.visibleQuestionSources(question));
    }

    public WorkbenchDtos.QuestionRefDto requireQuestionRef(CurrentUser actor, long questionId) {
        WorkbenchSupport.requireBusinessActor(actor);
        Snapshot snapshot = snapshot(actor);
        WbQuestionThread question = snapshot.questions.get(questionId);
        if (question == null || !snapshot.questionVisible(question)) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "问题不存在或不可见");
        }
        return new WorkbenchDtos.QuestionRefDto(question.getId(), question.getCode(), question.getTitle(),
            question.getStatus(), snapshot.visibleEventId(question));
    }

    public WbEvent requireVisibleEvent(CurrentUser actor, long eventId) {
        WorkbenchSupport.requireBusinessActor(actor);
        Snapshot snapshot = snapshot(actor);
        WbEvent event = snapshot.events.get(eventId);
        if (event == null || !snapshot.eventVisible(event)) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "事件不存在或不可见");
        }
        return event;
    }

    public WbQuestionThread requireVisibleQuestion(CurrentUser actor, long questionId) {
        WorkbenchSupport.requireBusinessActor(actor);
        Snapshot snapshot = snapshot(actor);
        WbQuestionThread question = snapshot.questions.get(questionId);
        if (question == null || !snapshot.questionVisible(question)) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "问题不存在或不可见");
        }
        return question;
    }

    public WbTask requireVisibleTask(CurrentUser actor, long taskId) {
        WorkbenchSupport.requireBusinessActor(actor);
        Snapshot snapshot = snapshot(actor);
        WbTask task = snapshot.tasks.get(taskId);
        if (task == null || !snapshot.taskVisible(task)) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "任务不存在或不可见");
        }
        return task;
    }

    public WbTask findTask(long taskId) {
        return store.findTask(taskId).orElse(null);
    }

    public WorkbenchDtos.MessageDto toMessageDto(CurrentUser actor, MessageQuery.Message message) {
        WorkbenchDtos.ReplyToDto replyTo = null;
        if (message.replyToMessageId() != null) {
            MessageQuery.Message target = messageQuery.findVisible(actor, Set.of(message.replyToMessageId()))
                .get(message.replyToMessageId());
            if (target != null) {
                replyTo = new WorkbenchDtos.ReplyToDto(target.id(), target.senderName(),
                    WorkbenchSupport.truncate(target.content(), 60));
            }
        }
        List<WorkbenchDtos.UserBrief> mentions = new ArrayList<>();
        if (!message.mentionedUserIds().isEmpty()) {
            Map<Long, UserDirectoryQuery.User> users =
                userDirectory.findUsers(actor, message.mentionedUserIds());
            for (Long id : message.mentionedUserIds()) {
                UserDirectoryQuery.User user = users.get(id);
                if (user != null) {
                    mentions.add(new WorkbenchDtos.UserBrief(user.id(), user.name()));
                }
            }
        }
        return new WorkbenchDtos.MessageDto(message.id(), message.code(), message.conversationId(),
            message.senderId(), message.senderName(), message.content(), message.sentAt(), replyTo,
            List.copyOf(mentions));
    }

    private WorkbenchDtos.WorkbenchDetail eventDetail(CurrentUser actor, Snapshot snapshot, WbEvent event) {
        List<WbQuestionThread> visibleQuestions = new ArrayList<>();
        for (WbQuestionThread question : snapshot.attachedQuestions(event.getId())) {
            if (snapshot.questionVisible(question)) {
                visibleQuestions.add(question);
            }
        }
        visibleQuestions.sort(Comparator
            .comparing(WbQuestionThread::getAskedAt, Comparator.nullsLast(Comparator.reverseOrder()))
            .thenComparing(WbQuestionThread::getId, Comparator.reverseOrder()));

        List<WbTask> visibleTasks = new ArrayList<>();
        for (WbTask task : snapshot.attachedTasks(event.getId())) {
            if (snapshot.taskVisible(task)) {
                visibleTasks.add(task);
            }
        }
        visibleTasks.sort(Comparator.comparing(WbTask::getId).reversed());

        List<WbEventEvidence> visibleEvidence = new ArrayList<>();
        for (WbEventEvidence evidence : snapshot.evidenceByEvent.getOrDefault(event.getId(), List.of())) {
            if (snapshot.visibleMessages.containsKey(evidence.getMessageId())) {
                visibleEvidence.add(evidence);
            }
        }

        List<WorkbenchDtos.QuestionDto> questionDtos = new ArrayList<>();
        for (WbQuestionThread question : visibleQuestions) {
            questionDtos.add(toQuestionDto(actor, snapshot, question, event));
        }
        List<WorkbenchDtos.TaskDto> taskDtos = new ArrayList<>();
        for (WbTask task : visibleTasks) {
            taskDtos.add(toTaskDto(actor, snapshot, task));
        }
        List<WorkbenchDtos.EventEvidenceDto> evidenceDtos = new ArrayList<>();
        List<WbEventEvidence> evidenceByTime = new ArrayList<>(visibleEvidence);
        evidenceByTime.sort(Comparator
            .comparing((WbEventEvidence e) -> snapshot.messageSentAt(e.getMessageId()),
                Comparator.nullsLast(Comparator.reverseOrder()))
            .thenComparing(WbEventEvidence::getMessageId, Comparator.reverseOrder()));
        for (WbEventEvidence evidence : evidenceByTime) {
            evidenceDtos.add(toEvidenceDto(actor, snapshot, evidence));
        }

        WorkbenchDtos.WorkbenchProgress progress = new WorkbenchDtos.WorkbenchProgress(
            snapshot.progressSummary(event), snapshot.progressEvidenceTime(event),
            snapshot.progressMessageIds(event));
        List<String> pendingTags = snapshot.pendingTags(visibleQuestions, visibleTasks);
        boolean related = snapshot.related(visibleQuestions, visibleTasks);
        List<Long> referenceIds = new ArrayList<>();
        for (WbQuestionReply reply : snapshot.allVisibleRepliesOf(visibleQuestions)) {
            referenceIds.add(reply.getMessageId());
        }
        for (WbQuestionThread question : visibleQuestions) {
            referenceIds.addAll(snapshot.visibleQuestionSources(question));
        }
        for (WbTask task : visibleTasks) {
            referenceIds.addAll(snapshot.visibleTaskSources(task));
        }
        referenceIds.addAll(snapshot.progressMessageIds(event));
        for (WbEventEvidence evidence : visibleEvidence) {
            referenceIds.add(evidence.getMessageId());
        }
        List<WorkbenchDtos.SourceMessageRef> sources = snapshot.sourceRefs(referenceIds);
        return new WorkbenchDtos.WorkbenchDetail(WorkbenchDtos.ITEM_EVENT, event.getId(), event.getId(),
            event.getCode(), event.getTitle(), nullToEmpty(event.getState()), pendingTags, sources, progress,
            snapshot.nextStep(event), snapshot.ownerName(event), related, List.copyOf(questionDtos),
            List.copyOf(taskDtos), List.copyOf(evidenceDtos));
    }

    private WorkbenchDtos.WorkbenchDetail questionDetail(CurrentUser actor, Snapshot snapshot,
                                                         WbQuestionThread question) {
        WbEvent visibleEvent = null;
        if (question.getEventId() != null) {
            WbEvent parent = snapshot.events.get(question.getEventId());
            if (parent != null && snapshot.eventVisible(parent)) {
                visibleEvent = parent;
            }
        }
        List<WorkbenchDtos.QuestionDto> questionDtos = List.of(toQuestionDto(actor, snapshot, question, visibleEvent));
        List<Long> sourceIds = snapshot.visibleQuestionSources(question);
        List<Long> referenceIds = new ArrayList<>(sourceIds);
        for (WbQuestionReply reply : snapshot.visibleReplies(question)) {
            referenceIds.add(reply.getMessageId());
        }
        OffsetDateTime evidenceTime = latestSentAt(snapshot, referenceIds);
        if (evidenceTime == null && question.getAskedAt() != null) {
            evidenceTime = WorkbenchSupport.toOffset(question.getAskedAt());
        }
        WorkbenchDtos.WorkbenchProgress progress = new WorkbenchDtos.WorkbenchProgress(
            question.getQuestionText(), evidenceTime, sourceIds);
        List<String> pendingTags = snapshot.pendingTags(List.of(question), List.of());
        boolean related = Objects.equals(question.getAskedBy(), actor.userId())
            || Objects.equals(question.getAssigneeId(), actor.userId());
        return new WorkbenchDtos.WorkbenchDetail(WorkbenchDtos.ITEM_QUESTION, question.getId(),
            visibleEvent == null ? null : visibleEvent.getId(), question.getCode(), question.getTitle(), "",
            pendingTags, snapshot.sourceRefs(referenceIds), progress, questionNextStep(question.getStatus()),
            snapshot.questionOwnerName(question), related, questionDtos, List.of(), List.of());
    }

    private Row eventRow(CurrentUser actor, Snapshot snapshot, WbEvent event) {
        List<WbQuestionThread> questions = new ArrayList<>();
        for (WbQuestionThread question : snapshot.attachedQuestions(event.getId())) {
            if (snapshot.questionVisible(question)) {
                questions.add(question);
            }
        }
        List<WbTask> tasks = new ArrayList<>();
        for (WbTask task : snapshot.attachedTasks(event.getId())) {
            if (snapshot.taskVisible(task)) {
                tasks.add(task);
            }
        }
        List<String> tags = snapshot.pendingTags(questions, tasks);
        boolean related = snapshot.related(questions, tasks);
        String progress = snapshot.progressSummary(event);
        String nextStep = snapshot.nextStep(event);
        String ownerName = snapshot.ownerName(event);
        OffsetDateTime evidenceTime = snapshot.progressEvidenceTime(event);
        SearchText search = new SearchText().add(event.getCode()).add(event.getTitle())
            .add(event.getState());
        for (WbQuestionThread question : questions) {
            search.add(question.getCode()).add(question.getTitle()).add(question.getQuestionText())
                .add(snapshot.userName(question.getAskedBy()))
                .add(snapshot.userName(question.getAssigneeId()));
            for (Long messageId : snapshot.visibleQuestionSources(question)) {
                search.add(snapshot.messageSearchText(messageId));
            }
            for (WbQuestionReply reply : snapshot.visibleReplies(question)) {
                search.add(snapshot.messageSearchText(reply.getMessageId()));
            }
        }
        for (WbTask task : tasks) {
            search.add(task.getCode()).add(task.getTaskText()).add(snapshot.userName(task.getOwnerId()));
            for (Long messageId : snapshot.visibleTaskSources(task)) {
                search.add(snapshot.messageSearchText(messageId));
            }
        }
        for (WbEventEvidence evidence : snapshot.evidenceByEvent.getOrDefault(event.getId(), List.of())) {
            if (snapshot.visibleMessages.containsKey(evidence.getMessageId())) {
                search.add(evidence.getSummary()).add(snapshot.messageSearchText(evidence.getMessageId()));
            }
        }
        return new Row(new WorkbenchDtos.EventSummary(WorkbenchDtos.ITEM_EVENT, event.getId(),
            event.getCode(), event.getTitle(), !tags.isEmpty(), tags, progress, nextStep, ownerName,
            evidenceTime, related), related, !tags.isEmpty(), search.value());
    }

    private Row questionRow(CurrentUser actor, Snapshot snapshot, WbQuestionThread question) {
        List<String> tags = snapshot.pendingTags(List.of(question), List.of());
        boolean related = Objects.equals(question.getAskedBy(), actor.userId())
            || Objects.equals(question.getAssigneeId(), actor.userId());
        List<Long> associated = new ArrayList<>(snapshot.visibleQuestionSources(question));
        for (WbQuestionReply reply : snapshot.visibleReplies(question)) {
            associated.add(reply.getMessageId());
        }
        OffsetDateTime evidenceTime = latestSentAt(snapshot, associated);
        if (evidenceTime == null && question.getAskedAt() != null) {
            evidenceTime = WorkbenchSupport.toOffset(question.getAskedAt());
        }
        SearchText search = new SearchText().add(question.getCode()).add(question.getTitle())
            .add(question.getQuestionText()).add(snapshot.userName(question.getAskedBy()))
            .add(snapshot.userName(question.getAssigneeId()));
        for (Long messageId : associated) {
            search.add(snapshot.messageSearchText(messageId));
        }
        WorkbenchDtos.EventSummary summary = new WorkbenchDtos.EventSummary(
            WorkbenchDtos.ITEM_QUESTION, question.getId(), question.getCode(), question.getTitle(),
            !tags.isEmpty(), tags, nullToEmpty(question.getQuestionText()),
            questionNextStep(question.getStatus()), snapshot.questionOwnerName(question),
            evidenceTime, related);
        return new Row(summary, related, !tags.isEmpty(), search.value());
    }

    private WorkbenchQueryService.Question toApiQuestion(Snapshot snapshot, WbQuestionThread question,
                                                         long visibleEventId) {
        return new WorkbenchQueryService.Question(question.getId(), question.getCode(), question.getTitle(),
            question.getQuestionText(), visibleEventId, question.getAssigneeId(), question.getStatus(),
            snapshot.visibleQuestionSources(question));
    }

    private WorkbenchQueryService.Task toApiTask(Snapshot snapshot, WbTask task) {
        return new WorkbenchQueryService.Task(task.getId(), task.getCode(), task.getTaskText(),
            task.getOwnerId(), task.getStatus(), nullToEmpty(task.getDueText()),
            snapshot.visibleTaskSources(task));
    }

    private WorkbenchDtos.QuestionDto toQuestionDto(CurrentUser actor, Snapshot snapshot,
                                                    WbQuestionThread question, WbEvent visibleEvent) {
        List<WorkbenchDtos.QuestionReplyDto> replies = new ArrayList<>();
        for (WbQuestionReply reply : snapshot.visibleReplies(question)) {
            MessageQuery.Message message = snapshot.visibleMessages.get(reply.getMessageId());
            replies.add(new WorkbenchDtos.QuestionReplyDto(reply.getId(), reply.getMessageId(),
                new WorkbenchDtos.UserBrief(reply.getRepliedBy(), snapshot.userName(reply.getRepliedBy())),
                message == null ? "" : message.content(),
                WorkbenchSupport.toOffset(reply.getCreatedAt())));
        }
        return new WorkbenchDtos.QuestionDto(question.getId(), question.getCode(),
            visibleEvent == null ? null : visibleEvent.getId(),
            visibleEvent == null ? null : visibleEvent.getCode(), question.getTitle(),
            question.getQuestionText(),
            new WorkbenchDtos.UserBrief(question.getAskedBy(), snapshot.userName(question.getAskedBy())),
            WorkbenchSupport.toOffset(question.getAskedAt()),
            question.getAssigneeId() == null ? null : new WorkbenchDtos.UserBrief(question.getAssigneeId(),
                snapshot.userName(question.getAssigneeId())),
            question.getStatus(), nullToEmpty(question.getKind()), nullToEmpty(question.getTopic()),
            snapshot.visibleQuestionSources(question), List.copyOf(replies),
            WorkbenchSupport.toOffset(question.getResolvedAt()), nullToEmpty(question.getVerifySummary()));
    }

    private WorkbenchDtos.TaskDto toTaskDto(CurrentUser actor, Snapshot snapshot, WbTask task) {
        WorkbenchDtos.PersonalTodoDto todo = null;
        WbPersonalTodo row = snapshot.personalTodos.get(task.getId());
        if (row != null) {
            todo = new WorkbenchDtos.PersonalTodoDto(row.getId(), row.getUserId(), row.getTaskId(),
                row.getTodoText(), row.getDueDate(), WorkbenchSupport.toOffset(row.getCreatedAt()),
                WorkbenchSupport.toOffset(row.getUpdatedAt()));
        }
        return new WorkbenchDtos.TaskDto(task.getId(), task.getCode(), task.getEventId(), task.getTaskText(),
            task.getOwnerId() == null ? null : new WorkbenchDtos.UserBrief(task.getOwnerId(),
                snapshot.userName(task.getOwnerId())),
            task.getStatus(), nullToEmpty(task.getDueText()),
            WorkbenchSupport.toOffset(task.getCompletedAt()), snapshot.visibleTaskSources(task), todo);
    }

    private WorkbenchDtos.EventEvidenceDto toEvidenceDto(CurrentUser actor, Snapshot snapshot,
                                                         WbEventEvidence evidence) {
        MessageQuery.Message message = snapshot.visibleMessages.get(evidence.getMessageId());
        if (message == null) {
            throw new IllegalStateException("Visible evidence message was not loaded");
        }
        return new WorkbenchDtos.EventEvidenceDto(evidence.getId(), evidence.getMessageId(), message.code(),
            message.conversationId(), conversationName(actor, message.conversationId()), message.senderId(),
            message.senderName(), message.sentAt(), nullToEmpty(evidence.getSummary()),
            nullToEmpty(evidence.getStage()), nullToEmpty(evidence.getKind()),
            nullToEmpty(evidence.getUseType()));
    }

    private String conversationName(CurrentUser actor, long conversationId) {
        try {
            ConversationQuery.Conversation conversation = conversationQuery.requireReadable(actor, conversationId);
            return nullToEmpty(conversation.name());
        } catch (BusinessException ignored) {
            // MessageQuery already clipped the message; fall back to empty name if core disagrees.
            return "";
        }
    }

    private Snapshot snapshot(CurrentUser actor) {
        return new Snapshot(actor, store, messageQuery, userDirectory);
    }

    private static OffsetDateTime latestSentAt(Snapshot snapshot, Collection<Long> messageIds) {
        OffsetDateTime latest = null;
        for (Long id : messageIds) {
            MessageQuery.Message message = snapshot.visibleMessages.get(id);
            if (message != null && (latest == null || message.sentAt().isAfter(latest))) {
                latest = message.sentAt();
            }
        }
        return latest;
    }

    private static String questionNextStep(String status) {
        return switch (nullToEmpty(status)) {
            case "UNCLAIMED" -> "待认领";
            case "OPEN", "REOPENED" -> "待回复";
            case "PARTIAL" -> "待验证";
            case "REPLIED" -> "待确认";
            case "CONFIRMED" -> "待解决";
            default -> "";
        };
    }

    private static String nullToEmpty(String value) {
        return value == null ? "" : value;
    }

    private static final Comparator<Row> ROW_ORDER = Comparator
        .comparing((Row r) -> r.pending, Comparator.reverseOrder())
        .thenComparing(r -> r.related, Comparator.reverseOrder())
        .thenComparing(r -> r.summary.evidenceTime(),
            Comparator.nullsLast(Comparator.reverseOrder()))
        .thenComparing(r -> r.summary.itemType())
        .thenComparingLong(r -> r.summary.itemId());

    private record Row(WorkbenchDtos.EventSummary summary, boolean related, boolean pending,
                       String searchText) {}

    private static final class SearchText {
        private final StringBuilder builder = new StringBuilder();

        SearchText add(String value) {
            if (value != null && !value.isBlank()) {
                builder.append(value.toLowerCase(Locale.ROOT)).append('\n');
            }
            return this;
        }

        String value() {
            return builder.toString();
        }
    }

    private static final class Snapshot {
        private final CurrentUser actor;
        private final MessageQuery messageQuery;
        private final Map<Long, WbEvent> events = new LinkedHashMap<>();
        private final Map<Long, List<WbEventEvidence>> evidenceByEvent = new HashMap<>();
        private final Map<Long, WbQuestionThread> questions = new LinkedHashMap<>();
        private final Map<Long, List<WbQuestionSourceMessage>> questionSources = new HashMap<>();
        private final Map<Long, List<WbQuestionReply>> repliesByQuestion = new HashMap<>();
        private final Map<Long, WbTask> tasks = new LinkedHashMap<>();
        private final Map<Long, List<WbTaskSourceMessage>> taskSources = new HashMap<>();
        private final Map<Long, MessageQuery.Message> visibleMessages;
        private final Map<Long, WbPersonalTodo> personalTodos = new HashMap<>();
        private final Map<Long, String> userNames = new HashMap<>();
        private final Map<Long, Boolean> eventVisibility = new HashMap<>();

        Snapshot(CurrentUser actor, WorkbenchStore store, MessageQuery messageQuery,
                 UserDirectoryQuery userDirectory) {
            this.actor = actor;
            this.messageQuery = messageQuery;
            for (WbEvent event : store.listEvents()) {
                events.put(event.getId(), event);
            }
            Set<Long> referencedMessages = new LinkedHashSet<>();
            for (WbEventEvidence evidence : store.listEvidence()) {
                evidenceByEvent.computeIfAbsent(evidence.getEventId(), k -> new ArrayList<>()).add(evidence);
                referencedMessages.add(evidence.getMessageId());
            }
            for (WbQuestionThread question : store.listQuestions()) {
                questions.put(question.getId(), question);
            }
            for (WbQuestionSourceMessage source : store.listQuestionSources()) {
                questionSources.computeIfAbsent(source.getQuestionId(), k -> new ArrayList<>()).add(source);
                referencedMessages.add(source.getMessageId());
            }
            for (WbQuestionReply reply : store.listQuestionReplies()) {
                repliesByQuestion.computeIfAbsent(reply.getQuestionId(), k -> new ArrayList<>()).add(reply);
                referencedMessages.add(reply.getMessageId());
            }
            for (WbTask task : store.listTasks()) {
                tasks.put(task.getId(), task);
            }
            for (WbTaskSourceMessage source : store.listTaskSources()) {
                taskSources.computeIfAbsent(source.getTaskId(), k -> new ArrayList<>()).add(source);
                referencedMessages.add(source.getMessageId());
            }
            this.visibleMessages = loadVisibleMessages(actor, referencedMessages);
            for (WbPersonalTodo todo : store.listPersonalTodosByUser(actor.userId())) {
                personalTodos.put(todo.getTaskId(), todo);
            }
            Set<Long> userIds = new LinkedHashSet<>();
            for (WbQuestionThread question : questions.values()) {
                if (question.getAskedBy() != null) {
                    userIds.add(question.getAskedBy());
                }
                if (question.getAssigneeId() != null) {
                    userIds.add(question.getAssigneeId());
                }
            }
            for (WbTask task : tasks.values()) {
                if (task.getOwnerId() != null) {
                    userIds.add(task.getOwnerId());
                }
            }
            for (WbQuestionReply reply : store.listQuestionReplies()) {
                if (reply.getRepliedBy() != null) {
                    userIds.add(reply.getRepliedBy());
                }
            }
            if (!userIds.isEmpty()) {
                Map<Long, UserDirectoryQuery.User> users = userDirectory.findUsers(actor, userIds);
                for (Map.Entry<Long, UserDirectoryQuery.User> entry : users.entrySet()) {
                    userNames.put(entry.getKey(), entry.getValue().name());
                }
            }
        }

        private Map<Long, MessageQuery.Message> loadVisibleMessages(CurrentUser actor,
                                                                   Collection<Long> messageIds) {
            if (messageIds.isEmpty()) {
                return Map.of();
            }
            Map<Long, MessageQuery.Message> result = new HashMap<>();
            List<Long> ids = new ArrayList<>(new LinkedHashSet<>(messageIds));
            for (int i = 0; i < ids.size(); i += 500) {
                Set<Long> chunk = new LinkedHashSet<>(ids.subList(i, Math.min(ids.size(), i + 500)));
                result.putAll(messageQuery.findVisible(actor, chunk));
            }
            return result;
        }

        List<Long> visibleQuestionSources(WbQuestionThread question) {
            List<Long> result = new ArrayList<>();
            for (WbQuestionSourceMessage source : questionSources.getOrDefault(question.getId(), List.of())) {
                if (visibleMessages.containsKey(source.getMessageId())) {
                    result.add(source.getMessageId());
                }
            }
            return List.copyOf(new LinkedHashSet<>(result));
        }

        List<WbQuestionReply> visibleReplies(WbQuestionThread question) {
            List<WbQuestionReply> result = new ArrayList<>();
            for (WbQuestionReply reply : repliesByQuestion.getOrDefault(question.getId(), List.of())) {
                if (visibleMessages.containsKey(reply.getMessageId())) {
                    result.add(reply);
                }
            }
            return result;
        }

        List<WbQuestionReply> allVisibleRepliesOf(List<WbQuestionThread> questionList) {
            List<WbQuestionReply> result = new ArrayList<>();
            for (WbQuestionThread question : questionList) {
                result.addAll(visibleReplies(question));
            }
            return result;
        }

        List<Long> visibleTaskSources(WbTask task) {
            List<Long> result = new ArrayList<>();
            for (WbTaskSourceMessage source : taskSources.getOrDefault(task.getId(), List.of())) {
                if (visibleMessages.containsKey(source.getMessageId())) {
                    result.add(source.getMessageId());
                }
            }
            return List.copyOf(new LinkedHashSet<>(result));
        }

        boolean questionVisible(WbQuestionThread question) {
            boolean hasAssociation = !questionSources.getOrDefault(question.getId(), List.of()).isEmpty()
                || !repliesByQuestion.getOrDefault(question.getId(), List.of()).isEmpty();
            if (hasAssociation) {
                if (!visibleQuestionSources(question).isEmpty()) {
                    return true;
                }
                return !visibleReplies(question).isEmpty();
            }
            return Objects.equals(question.getAskedBy(), actor.userId())
                || Objects.equals(question.getAssigneeId(), actor.userId());
        }

        List<WbQuestionThread> attachedQuestions(long eventId) {
            return questions.values().stream()
                .filter(question -> Objects.equals(question.getEventId(), eventId))
                .toList();
        }

        List<WbTask> attachedTasks(long eventId) {
            return tasks.values().stream()
                .filter(task -> Objects.equals(task.getEventId(), eventId))
                .toList();
        }

        boolean taskVisible(WbTask task) {
            if (!taskSources.getOrDefault(task.getId(), List.of()).isEmpty()) {
                return !visibleTaskSources(task).isEmpty();
            }
            WbEvent event = events.get(task.getEventId());
            return event != null && eventVisible(event);
        }

        boolean eventVisible(WbEvent event) {
            return eventVisibility.computeIfAbsent(event.getId(), id -> {
                for (WbEventEvidence evidence : evidenceByEvent.getOrDefault(id, List.of())) {
                    if (visibleMessages.containsKey(evidence.getMessageId())) {
                        return true;
                    }
                }
                for (WbQuestionThread question : attachedQuestions(id)) {
                    boolean hasSource = !questionSources.getOrDefault(question.getId(), List.of()).isEmpty()
                        || !repliesByQuestion.getOrDefault(question.getId(), List.of()).isEmpty();
                    if (hasSource && (!visibleQuestionSources(question).isEmpty()
                        || !visibleReplies(question).isEmpty())) {
                        return true;
                    }
                }
                for (WbTask task : attachedTasks(id)) {
                    if (!taskSources.getOrDefault(task.getId(), List.of()).isEmpty()
                        && !visibleTaskSources(task).isEmpty()) {
                        return true;
                    }
                }
                return false;
            });
        }

        Long visibleEventId(WbQuestionThread question) {
            if (question.getEventId() == null) {
                return null;
            }
            WbEvent event = events.get(question.getEventId());
            return event != null && eventVisible(event) ? event.getId() : null;
        }

        String userName(Long userId) {
            if (userId == null) {
                return "";
            }
            return userNames.getOrDefault(userId, "用户" + userId);
        }

        String messageSearchText(long messageId) {
            MessageQuery.Message message = visibleMessages.get(messageId);
            if (message == null) {
                return "";
            }
            return message.code() + " " + message.senderName() + " " + message.content();
        }

        private WbEventEvidence latestNormalEvidence(WbEvent event) {
            WbEventEvidence latest = null;
            for (WbEventEvidence evidence : evidenceByEvent.getOrDefault(event.getId(), List.of())) {
                if (!visibleMessages.containsKey(evidence.getMessageId())) {
                    continue;
                }
                if ("CONTEXT_ONLY".equals(evidence.getUseType())) {
                    continue;
                }
                if (latest == null || compareOrder(evidence, latest) > 0) {
                    latest = evidence;
                }
            }
            return latest;
        }

        private int compareOrder(WbEventEvidence left, WbEventEvidence right) {
            int leftOrder = left.getSortOrder() == null ? 0 : left.getSortOrder();
            int rightOrder = right.getSortOrder() == null ? 0 : right.getSortOrder();
            if (leftOrder != rightOrder) {
                return Integer.compare(leftOrder, rightOrder);
            }
            long leftId = left.getId() == null ? 0 : left.getId();
            long rightId = right.getId() == null ? 0 : right.getId();
            return Long.compare(leftId, rightId);
        }

        String evidenceSummary(WbEventEvidence evidence) {
            if (evidence.getSummary() != null && !evidence.getSummary().isBlank()) {
                return evidence.getSummary();
            }
            MessageQuery.Message message = visibleMessages.get(evidence.getMessageId());
            return message == null ? "" : WorkbenchSupport.truncate(message.content(), 500);
        }

        OffsetDateTime progressEvidenceTime(WbEvent event) {
            WbEventEvidence latest = latestNormalEvidence(event);
            if (latest == null) {
                return null;
            }
            MessageQuery.Message message = visibleMessages.get(latest.getMessageId());
            return message == null ? null : message.sentAt();
        }

        String progressSummary(WbEvent event) {
            WbEventEvidence latest = latestNormalEvidence(event);
            return latest == null ? "" : evidenceSummary(latest);
        }

        List<Long> progressMessageIds(WbEvent event) {
            List<WbEventEvidence> normal = new ArrayList<>();
            for (WbEventEvidence evidence : evidenceByEvent.getOrDefault(event.getId(), List.of())) {
                if (visibleMessages.containsKey(evidence.getMessageId())
                    && !"CONTEXT_ONLY".equals(evidence.getUseType())) {
                    normal.add(evidence);
                }
            }
            normal.sort((left, right) -> {
                int order = Integer.compare(left.getSortOrder() == null ? 0 : left.getSortOrder(),
                    right.getSortOrder() == null ? 0 : right.getSortOrder());
                return order != 0 ? order : Long.compare(
                    left.getId() == null ? 0 : left.getId(), right.getId() == null ? 0 : right.getId());
            });
            List<Long> result = new ArrayList<>();
            for (WbEventEvidence evidence : normal) {
                result.add(evidence.getMessageId());
            }
            return List.copyOf(new LinkedHashSet<>(result));
        }

        OffsetDateTime messageSentAt(long messageId) {
            MessageQuery.Message message = visibleMessages.get(messageId);
            return message == null ? null : message.sentAt();
        }

        List<String> pendingTags(List<WbQuestionThread> questionList, List<WbTask> taskList) {
            boolean waitMe = false;
            boolean waitOther = false;
            boolean todo = false;
            for (WbQuestionThread question : questionList) {
                if (Objects.equals(question.getAssigneeId(), actor.userId())
                    && List.of("OPEN", "REOPENED", "PARTIAL").contains(question.getStatus())) {
                    waitMe = true;
                }
                if (Objects.equals(question.getAskedBy(), actor.userId())
                    && List.of("UNCLAIMED", "OPEN", "REOPENED").contains(question.getStatus())) {
                    waitOther = true;
                }
            }
            for (WbTask task : taskList) {
                if (Objects.equals(task.getOwnerId(), actor.userId())
                    && !"COMPLETED".equals(task.getStatus())) {
                    todo = true;
                }
            }
            List<String> tags = new ArrayList<>();
            if (waitMe) {
                tags.add("等我答");
            }
            if (waitOther) {
                tags.add("等对方答");
            }
            if (todo) {
                tags.add("我要做");
            }
            return List.copyOf(tags);
        }

        boolean related(List<WbQuestionThread> questionList, List<WbTask> taskList) {
            for (WbQuestionThread question : questionList) {
                if (Objects.equals(question.getAskedBy(), actor.userId())
                    || Objects.equals(question.getAssigneeId(), actor.userId())) {
                    return true;
                }
            }
            for (WbTask task : taskList) {
                if (Objects.equals(task.getOwnerId(), actor.userId())) {
                    return true;
                }
            }
            return false;
        }

        String nextStep(WbEvent event) {
            for (WbTask task : attachedTasks(event.getId())) {
                if (taskVisible(task) && !"COMPLETED".equals(task.getStatus())) {
                    return nullToEmpty(task.getTaskText());
                }
            }
            for (WbQuestionThread question : attachedQuestions(event.getId())) {
                if (questionVisible(question) && isActiveQuestion(question.getStatus())) {
                    return nullToEmpty(question.getTitle());
                }
            }
            return "";
        }

        String ownerName(WbEvent event) {
            List<WbQuestionThread> visibleQuestions = new ArrayList<>();
            for (WbQuestionThread question : attachedQuestions(event.getId())) {
                if (questionVisible(question)) {
                    visibleQuestions.add(question);
                }
            }
            List<WbTask> visibleTasks = new ArrayList<>();
            for (WbTask task : attachedTasks(event.getId())) {
                if (taskVisible(task)) {
                    visibleTasks.add(task);
                }
            }
            return ownerName(visibleQuestions, visibleTasks);
        }

        String ownerName(List<WbQuestionThread> questionList, List<WbTask> taskList) {
            Set<String> names = new LinkedHashSet<>();
            boolean pendingWork = false;
            for (WbTask task : taskList) {
                if (!"COMPLETED".equals(task.getStatus())) {
                    pendingWork = true;
                    if (task.getOwnerId() != null) {
                        names.add(userName(task.getOwnerId()));
                    }
                }
            }
            for (WbQuestionThread question : questionList) {
                if (isActiveQuestion(question.getStatus())) {
                    pendingWork = true;
                    if (question.getAssigneeId() != null) {
                        names.add(userName(question.getAssigneeId()));
                    }
                }
            }
            if (!names.isEmpty()) {
                return String.join("、", names);
            }
            return pendingWork ? "待认领" : "待核实";
        }

        private boolean isActiveQuestion(String status) {
            return List.of("UNCLAIMED", "OPEN", "REOPENED", "PARTIAL").contains(status);
        }

        String questionOwnerName(WbQuestionThread question) {
            return question.getAssigneeId() == null ? "待认领" : userName(question.getAssigneeId());
        }

        List<WorkbenchDtos.SourceMessageRef> sourceRefs(Collection<Long> messageIds) {
            Set<Long> ids = new TreeSet<>(messageIds);
            List<WorkbenchDtos.SourceMessageRef> result = new ArrayList<>();
            for (Long id : ids) {
                MessageQuery.Message message = visibleMessages.get(id);
                if (message != null) {
                    result.add(new WorkbenchDtos.SourceMessageRef(message.id(), message.code(),
                        message.conversationId()));
                }
            }
            return List.copyOf(result);
        }
    }
}
