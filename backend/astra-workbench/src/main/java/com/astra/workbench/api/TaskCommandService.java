package com.astra.workbench.api;

import com.astra.common.security.CurrentUser;
import java.util.List;

public interface TaskCommandService {
  record Create(long eventId, String text, Long ownerId, String dueText,
                List<Long> sourceMessageIds) {
    public Create {
      sourceMessageIds = List.copyOf(sourceMessageIds);
    }
  }

  /** Agent must claim the approved call first. Recheck visibility and ownership here. */
  WorkbenchQueryService.Task create(CurrentUser actor, Create command);
}
