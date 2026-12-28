package com.astra.workbench.api;

import com.astra.common.security.CurrentUser;
import java.util.List;

public interface QuestionCommandService {
  record Create(Long eventId, String title, String questionText, Long assigneeId,
                List<Long> sourceMessageIds) {
    public Create {
      sourceMessageIds = List.copyOf(sourceMessageIds);
    }
  }

  /** Agent must claim the approved call first. Recheck visibility and ownership here. */
  WorkbenchQueryService.Question create(CurrentUser actor, Create command);
}
