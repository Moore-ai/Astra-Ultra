package com.astra.workbench.api;

import com.astra.common.security.CurrentUser;
import java.util.List;

public interface WorkbenchQueryService {
  record Question(long id, String code, String title, String questionText, Long eventId,
                  Long assigneeId, String status, List<Long> sourceMessageIds) {}

  record Task(long id, String code, String text, Long ownerId, String status, String dueText,
              List<Long> sourceMessageIds) {}

  record Event(long id, String code, String title, String progressSummary, String nextStep,
               List<Question> questions, List<Task> tasks, List<Long> evidenceMessageIds) {}

  /** Only visible data, excluding private personal to-dos. */
  Event analyzeEvent(CurrentUser actor, long eventId);

  Question requireQuestion(CurrentUser actor, long questionId);
}
