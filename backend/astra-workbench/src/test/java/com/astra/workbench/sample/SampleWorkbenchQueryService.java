package com.astra.workbench.sample;

import com.astra.common.error.BusinessException;
import com.astra.common.error.ErrorCode;
import com.astra.common.security.CurrentUser;
import com.astra.core.api.MessageQuery;
import com.astra.workbench.api.WorkbenchQueryService;
import com.astra.workbench.testsupport.SeedFixture;
import com.astra.workbench.testsupport.WorkbenchVisibility;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * M0 test-scope sample implementation of WorkbenchQueryService for Agent call/assertion samples.
 * It clips all facts to the actor's readable messages; real Spring/MyBatis beans are delivered in G3.
 */
public final class SampleWorkbenchQueryService implements WorkbenchQueryService {
    private final SeedFixture fixture;
    private final MessageQuery messageQuery;

    public SampleWorkbenchQueryService(SeedFixture fixture, MessageQuery messageQuery) {
        this.fixture = fixture;
        this.messageQuery = messageQuery;
    }

    @Override
    public Event analyzeEvent(CurrentUser actor, long eventId) {
        WorkbenchVisibility.requireBusinessActor(actor);
        SeedFixture.Event event = fixture.event(eventId);
        if (event == null || !WorkbenchVisibility.eventVisible(fixture, messageQuery, actor, event)) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "事件不存在或不可见");
        }
        List<Long> evidenceIds = event.evidence().stream()
            .map(SeedFixture.Evidence::messageId)
            .toList();
        Map<Long, MessageQuery.Message> visibleEvidence = messageQuery.findVisible(actor, new java.util.LinkedHashSet<>(evidenceIds));
        List<Long> visibleEvidenceIds = new ArrayList<>();
        for (Long id : evidenceIds) {
            if (visibleEvidence.containsKey(id)) {
                visibleEvidenceIds.add(id);
            }
        }

        List<Question> questions = new ArrayList<>();
        for (SeedFixture.Question question : fixture.questions().values()) {
            if (Objects.equals(question.eventId(), event.id())
                && WorkbenchVisibility.questionVisible(fixture, messageQuery, actor, question)) {
                questions.add(toQuestion(actor, question));
            }
        }

        List<Task> tasks = new ArrayList<>();
        for (SeedFixture.Task task : fixture.tasks().values()) {
            if (task.eventId() == event.id()
                && WorkbenchVisibility.taskVisible(fixture, messageQuery, actor, task)) {
                tasks.add(toTask(actor, task));
            }
        }

        // M0 sample derivation: latest visible non-blank evidence summary, then first pending task/question.
        SeedFixture.Evidence latest = null;
        for (SeedFixture.Evidence evidence : event.evidence()) {
            if (!visibleEvidence.containsKey(evidence.messageId())) {
                continue;
            }
            if (evidence.summary() == null || evidence.summary().isBlank()) {
                continue;
            }
            if (latest == null || evidence.sortOrder() > latest.sortOrder()) {
                latest = evidence;
            }
        }
        String progressSummary = latest == null ? "" : latest.summary();
        String nextStep = "";
        for (Task task : tasks) {
            if (!"COMPLETED".equals(task.status())) {
                nextStep = task.text();
                break;
            }
        }
        if (nextStep.isEmpty()) {
            for (Question question : questions) {
                if ("UNCLAIMED".equals(question.status()) || "OPEN".equals(question.status())) {
                    nextStep = question.title();
                    break;
                }
            }
        }
        return new Event(event.id(), event.code(), event.title(), progressSummary, nextStep,
            List.copyOf(questions), List.copyOf(tasks), List.copyOf(visibleEvidenceIds));
    }

    @Override
    public Question requireQuestion(CurrentUser actor, long questionId) {
        WorkbenchVisibility.requireBusinessActor(actor);
        SeedFixture.Question question = fixture.question(questionId);
        if (question == null
            || !WorkbenchVisibility.questionVisible(fixture, messageQuery, actor, question)) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "问题不存在或不可见");
        }
        return toQuestion(actor, question);
    }

    private Question toQuestion(CurrentUser actor, SeedFixture.Question question) {
        List<Long> visibleSources = WorkbenchVisibility.visibleSources(
            fixture, messageQuery, actor, question.sourceMessageIds());
        Long eventId = null;
        if (question.eventId() != null) {
            SeedFixture.Event event = fixture.event(question.eventId());
            if (event != null && WorkbenchVisibility.eventVisible(fixture, messageQuery, actor, event)) {
                eventId = question.eventId();
            }
        }
        return new Question(question.id(), question.code(), question.title(), question.questionText(),
            eventId, question.assigneeId(), question.status(), visibleSources);
    }

    private Task toTask(CurrentUser actor, SeedFixture.Task task) {
        List<Long> visibleSources = WorkbenchVisibility.visibleSources(
            fixture, messageQuery, actor, task.sourceMessageIds());
        return new Task(task.id(), task.code(), task.text(), task.ownerId(), task.status(),
            task.dueText() == null ? "" : task.dueText(), visibleSources);
    }
}
